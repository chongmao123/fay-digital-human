# -*- coding: utf-8 -*-
"""前端契约兼容层的 SQLite 存储。所有 SQL 均参数化；无第三方依赖。"""
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time

SCRYPT_N = 2 ** 14
SCRYPT_R = 8
SCRYPT_P = 1

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    account TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    permissions TEXT NOT NULL,
    status TEXT NOT NULL,
    weather_city_code TEXT,
    weather_api_key TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    remember30days INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS items (
    kind TEXT NOT NULL,
    id TEXT PRIMARY KEY,
    owner_user_id TEXT,
    status TEXT NOT NULL DEFAULT 'enabled',
    created_at TEXT NOT NULL,
    data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_kind ON items(kind);
CREATE TABLE IF NOT EXISTS interactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    question TEXT,
    reply TEXT,
    created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def hash_password(password):
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode('utf-8'), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
    return 'scrypt${}${}${}'.format(salt.hex(), dk.hex(), SCRYPT_N)


def verify_password(stored, password):
    try:
        algorithm, salt_hex, hash_hex, _n = stored.split('$')
        if algorithm != 'scrypt':
            return False
        dk = hashlib.scrypt(password.encode('utf-8'), salt=bytes.fromhex(salt_hex),
                            n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
        return hmac.compare_digest(dk.hex(), hash_hex)
    except (ValueError, TypeError):
        return False


def token_hash(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


class Store:
    def __init__(self, path):
        parent = os.path.dirname(os.path.abspath(path))
        if parent:
            os.makedirs(parent, exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)
        self.conn.commit()
        self._ensure_seed()

    def close(self):
        self.conn.close()

    # ---------- users ----------
    def find_user(self, account):
        return self.conn.execute('SELECT * FROM users WHERE account = ?', (account,)).fetchone()

    def get_user(self, user_id):
        return self.conn.execute('SELECT * FROM users WHERE id = ?', (user_id,)).fetchone()

    def list_users(self):
        return self.conn.execute('SELECT * FROM users ORDER BY created_at, id').fetchall()

    def create_user(self, fields, password):
        uid = fields.get('id') or 'u-' + str(int(time.time() * 1000))
        self.conn.execute(
            'INSERT INTO users(id, account, username, password_hash, role, permissions, status, '
            'weather_city_code, weather_api_key, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
            (uid, fields['account'], fields['username'], hash_password(password), fields['role'],
             json.dumps(fields['permissions'], ensure_ascii=False), fields['status'],
             fields.get('weatherCityCode'), fields.get('weatherApiKey'), fields['createdAt']),
        )
        self.conn.commit()
        return self.get_user(uid)

    def update_user(self, user_id, fields, password=None):
        current = self.get_user(user_id)
        if current is None:
            return None
        merged = {
            'account': fields.get('account', current['account']),
            'username': fields.get('username', current['username']),
            'role': fields.get('role', current['role']),
            'permissions': fields.get('permissions', json.loads(current['permissions'])),
            'status': fields.get('status', current['status']),
            'weatherCityCode': fields.get('weatherCityCode', current['weather_city_code']),
            'weatherApiKey': fields.get('weatherApiKey', current['weather_api_key']),
            'password_hash': hash_password(password) if password else current['password_hash'],
        }
        self.conn.execute(
            'UPDATE users SET account=?, username=?, role=?, permissions=?, status=?, '
            'weather_city_code=?, weather_api_key=?, password_hash=? WHERE id=?',
            (merged['account'], merged['username'], merged['role'],
             json.dumps(merged['permissions'], ensure_ascii=False), merged['status'],
             merged['weatherCityCode'], merged['weatherApiKey'], merged['password_hash'], user_id),
        )
        self.conn.commit()
        return self.get_user(user_id)

    def set_user_status(self, user_id, status):
        self.conn.execute('UPDATE users SET status = ? WHERE id = ?', (status, user_id))
        self.conn.commit()

    def delete_user(self, user_id):
        self.conn.execute('DELETE FROM sessions WHERE user_id = ?', (user_id,))
        cur = self.conn.execute('DELETE FROM users WHERE id = ?', (user_id,))
        self.conn.commit()
        return cur.rowcount > 0

    @staticmethod
    def public_user(row):
        return {
            'id': row['id'],
            'username': row['username'],
            'account': row['account'],
            'role': row['role'],
            'permissions': json.loads(row['permissions']),
            'status': row['status'],
            'weatherCityCode': row['weather_city_code'],
            'weatherApiKeyConfigured': bool(row['weather_api_key']),
            'createdAt': row['created_at'],
        }

    # ---------- sessions ----------
    def create_session(self, user_id, ttl_ms, remember):
        token = secrets.token_urlsafe(32)
        self.conn.execute(
            'INSERT INTO sessions(token_hash, user_id, expires_at, remember30days) VALUES(?,?,?,?)',
            (token_hash(token), user_id, int(time.time() * 1000 + ttl_ms), int(bool(remember))),
        )
        self.conn.commit()
        return token

    def session_user(self, token):
        if not token:
            return None
        return self.conn.execute(
            'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id '
            'WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = "enabled"',
            (token_hash(token), int(time.time() * 1000)),
        ).fetchone()

    def delete_session(self, token):
        cur = self.conn.execute('DELETE FROM sessions WHERE token_hash = ?', (token_hash(token),))
        self.conn.commit()
        return cur.rowcount > 0

    def expire_all_sessions(self):
        """测试用：令当前所有 token 立即过期。"""
        self.conn.execute('UPDATE sessions SET expires_at = 0')
        self.conn.commit()

    def delete_all_sessions_for_user(self, user_id):
        self.conn.execute('DELETE FROM sessions WHERE user_id = ?', (user_id,))
        self.conn.commit()

    # ---------- generic items ----------
    def list_items(self, kind):
        rows = self.conn.execute(
            'SELECT data FROM items WHERE kind = ? ORDER BY created_at, id', (kind,)
        ).fetchall()
        return [json.loads(row['data']) for row in rows]

    def get_item(self, kind, item_id):
        row = self.conn.execute(
            'SELECT data FROM items WHERE kind = ? AND id = ?', (kind, item_id)
        ).fetchone()
        return json.loads(row['data']) if row else None

    def put_item(self, kind, data):
        self.conn.execute(
            'INSERT INTO items(kind, id, owner_user_id, status, created_at, data) VALUES(?,?,?,?,?,?)',
            (kind, data['id'], data.get('ownerUserId'), data.get('status', 'enabled'),
             data.get('createdAt', ''), json.dumps(data, ensure_ascii=False)),
        )
        self.conn.commit()
        return data

    def update_item(self, kind, item_id, patch):
        current = self.get_item(kind, item_id)
        if current is None:
            return None
        current.update(patch)
        self.conn.execute(
            'UPDATE items SET owner_user_id=?, status=?, created_at=?, data=? WHERE kind=? AND id=?',
            (current.get('ownerUserId'), current.get('status', 'enabled'),
             current.get('createdAt', ''), json.dumps(current, ensure_ascii=False), kind, item_id),
        )
        self.conn.commit()
        return current

    def delete_item(self, kind, item_id):
        cur = self.conn.execute('DELETE FROM items WHERE kind = ? AND id = ?', (kind, item_id))
        self.conn.commit()
        return cur.rowcount > 0

    # ---------- interactions / meta ----------
    def add_interaction(self, user_id, question, reply):
        self.conn.execute(
            'INSERT INTO interactions(user_id, question, reply, created_at) VALUES(?,?,?,?)',
            (user_id, question, reply, int(time.time() * 1000)),
        )
        self.conn.commit()

    def count_interactions(self, since_ms=None, user_id=None):
        where, params = [], []
        if since_ms is not None:
            where.append('created_at >= ?')
            params.append(since_ms)
        if user_id is not None:
            where.append('user_id = ?')
            params.append(user_id)
        sql = 'SELECT COUNT(*) AS n FROM interactions'
        if where:
            sql += ' WHERE ' + ' AND '.join(where)
        return self.conn.execute(sql, params).fetchone()['n']

    def get_meta(self, key, default=None):
        row = self.conn.execute('SELECT value FROM meta WHERE key = ?', (key,)).fetchone()
        return row['value'] if row else default

    def set_meta(self, key, value):
        self.conn.execute(
            'INSERT INTO meta(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
            (key, value),
        )
        self.conn.commit()

    # ---------- seed ----------
    def _ensure_seed(self):
        from .seed import ITEMS, META, TREND_COUNTS, USERS
        # 演示账号初始口令与前端登录页快捷填充按钮保持一致；真实部署请首次登录后修改。
        if self.conn.execute('SELECT COUNT(*) AS n FROM users').fetchone()['n'] == 0:
            for user in USERS:
                self.create_user(user, '123456')
            for kind, data in ITEMS:
                self.put_item(kind, data)
            for key, value in META.items():
                self.set_meta(key, value)
            day_ms = 24 * 3600 * 1000
            today = int(time.time() * 1000) // day_ms * day_ms
            for days_ago, count in enumerate(reversed(TREND_COUNTS)):
                ts = today - days_ago * day_ms + 3600 * 1000
                for _ in range(count):
                    self.conn.execute(
                        'INSERT INTO interactions(user_id, question, reply, created_at) VALUES(?,?,?,?)',
                        ('seed', '演示交互', '演示回复', ts),
                    )
            self.conn.commit()

    def daily_interaction_counts(self, days=7):
        day_ms = 24 * 3600 * 1000
        today = int(time.time() * 1000) // day_ms * day_ms
        rows = self.conn.execute(
            'SELECT created_at FROM interactions WHERE created_at >= ?', (today - (days - 1) * day_ms,)
        ).fetchall()
        counts = [0] * days
        for row in rows:
            index = days - 1 - (today - row['created_at']) // day_ms
            if 0 <= index < days:
                counts[index] += 1
        return counts
