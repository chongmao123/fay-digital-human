# -*- coding: utf-8 -*-
"""前端契约兼容路由：/api/auth/* 与 /api/users*。"""
import json
import sqlite3
import time
from functools import wraps

from flask import Blueprint, current_app, g, jsonify, request

from .store import Store, verify_password

bp = Blueprint('amber_api', __name__, url_prefix='/api')

PERMISSION_KEYS = {
    'digital_human', 'avatar', 'background', 'voice', 'knowledge_doc', 'knowledge_qa',
    'resource_video', 'resource_doc', 'resource_3d', 'agent',
}


def _store():
    return current_app.extensions['amber_store']


def _error(status, message):
    return jsonify({'code': status, 'message': message}), status


def _bearer_token():
    header = request.headers.get('Authorization', '')
    return header[7:].strip() if header.startswith('Bearer ') else ''


def _current_user():
    return _store().session_user(_bearer_token())


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if user is None:
            return _error(401, '未授权')
        g.amber_user = user
        return fn(*args, **kwargs)
    return wrapper


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if user is None:
            return _error(401, '未授权')
        if user['role'] != 'admin':
            return _error(403, '拒绝访问')
        g.amber_user = user
        return fn(*args, **kwargs)
    return wrapper


# shortcut: 单进程内存限流；多实例部署需换成共享存储（Redis 等）。
_LOGIN_ATTEMPTS = {}
_MAX_ATTEMPTS = 10
_WINDOW_SEC = 15 * 60


def _rate_limited(account):
    now = time.time()
    attempts = [t for t in _LOGIN_ATTEMPTS.get(account, []) if now - t < _WINDOW_SEC]
    _LOGIN_ATTEMPTS[account] = attempts
    return len(attempts) >= _MAX_ATTEMPTS


def _record_failure(account):
    _LOGIN_ATTEMPTS.setdefault(account, []).append(time.time())


def _clear_failures(account):
    _LOGIN_ATTEMPTS.pop(account, None)


@bp.post('/auth/login')
def login():
    data = request.get_json(silent=True) or {}
    account = data.get('account')
    password = data.get('password')
    account = account.strip() if isinstance(account, str) else ''
    if not account or not isinstance(password, str) or not password:
        return _error(400, '账号和密码不能为空')
    if _rate_limited(account):
        return _error(429, '尝试次数过多，请稍后再试')

    user = _store().find_user(account)
    if user is None or not verify_password(user['password_hash'], password):
        _record_failure(account)
        return _error(401, '账号或密码错误')
    if user['status'] != 'enabled':
        return _error(403, '当前账号已被禁用，请联系管理员')
    _clear_failures(account)

    remember = bool(data.get('remember30Days'))
    ttl_ms = (30 * 24 * 3600 * 1000) if remember else (12 * 3600 * 1000)
    token = _store().create_session(user['id'], ttl_ms, remember)
    return jsonify({
        'token': token,
        'user': Store.public_user(user),
        'expiresAt': int(time.time() * 1000 + ttl_ms),
        'remember30Days': remember,
    })


@bp.get('/auth/me')
@require_auth
def auth_me():
    return jsonify(Store.public_user(g.amber_user))


@bp.post('/auth/logout')
@require_auth
def auth_logout():
    _store().delete_session(_bearer_token())
    return jsonify({'result': 'successful'})


@bp.get('/users')
@require_admin
def list_users():
    return jsonify([Store.public_user(row) for row in _store().list_users()])


def _validate_user_payload(data, require_account=False, require_password=False):
    if not isinstance(data, dict):
        return '请求格式错误'
    if 'account' in data and (not isinstance(data['account'], str) or not data['account'].strip()):
        return '账号不能为空'
    if require_account and 'account' not in data:
        return '账号不能为空'
    if 'username' in data and (not isinstance(data['username'], str) or not data['username'].strip()):
        return '用户名不能为空'
    if require_password and (not isinstance(data.get('password'), str) or not data['password']):
        return '密码不能为空'
    if 'password' in data and (not isinstance(data['password'], str) or not data['password']):
        return '密码不能为空'
    if 'role' in data and data['role'] not in ('admin', 'user'):
        return '角色不合法'
    if 'status' in data and data['status'] not in ('enabled', 'disabled'):
        return '状态不合法'
    if 'permissions' in data:
        perms = data['permissions']
        if not isinstance(perms, list) or any(p not in PERMISSION_KEYS for p in perms):
            return '权限项不合法'
    for key in ('weatherCityCode', 'weatherApiKey'):
        if key in data and data[key] is not None and not isinstance(data[key], str):
            return f'{key} 不合法'
    return None


@bp.post('/users')
@require_admin
def create_user():
    data = request.get_json(silent=True) or {}
    invalid = _validate_user_payload(data, require_account=True, require_password=True)
    if invalid:
        return _error(400, invalid)
    if 'username' not in data:
        return _error(400, '用户名不能为空')
    fields = {
        'account': data['account'].strip(),
        'username': data['username'].strip(),
        'role': data.get('role', 'user'),
        'permissions': data.get('permissions', []),
        'status': data.get('status', 'enabled'),
        'weatherCityCode': data.get('weatherCityCode'),
        'weatherApiKey': data.get('weatherApiKey'),
        'createdAt': time.strftime('%Y-%m-%d %H:%M:%S'),
    }
    try:
        created = _store().create_user(fields, data['password'])
    except sqlite3.IntegrityError:
        return _error(400, '账号已存在')
    return jsonify(Store.public_user(created))


@bp.put('/users/<user_id>')
@require_admin
def update_user(user_id):
    if _store().get_user(user_id) is None:
        return _error(404, '用户不存在')
    data = request.get_json(silent=True) or {}
    invalid = _validate_user_payload(data)
    if invalid:
        return _error(400, invalid)
    fields = {key: data[key] for key in (
        'account', 'username', 'role', 'permissions', 'status', 'weatherCityCode', 'weatherApiKey'
    ) if key in data}
    if 'account' in fields:
        fields['account'] = fields['account'].strip()
    if 'username' in fields:
        fields['username'] = fields['username'].strip()
    try:
        updated = _store().update_user(user_id, fields, data.get('password'))
    except sqlite3.IntegrityError:
        return _error(400, '账号已存在')
    return jsonify(Store.public_user(updated))


@bp.patch('/users/<user_id>/status')
@require_admin
def toggle_user_status(user_id):
    if _store().get_user(user_id) is None:
        return _error(404, '用户不存在')
    data = request.get_json(silent=True) or {}
    status = data.get('status')
    if status not in ('enabled', 'disabled'):
        return _error(400, '状态不合法')
    _store().set_user_status(user_id, status)
    if status == 'disabled':
        _store().delete_all_sessions_for_user(user_id)
    return jsonify({'result': 'successful'})


@bp.delete('/users/<user_id>')
@require_admin
def delete_user(user_id):
    if not _store().delete_user(user_id):
        return _error(404, '用户不存在')
    return jsonify({'result': 'successful'})


# ---------- 通用资源 CRUD（数字人 / 形象 / 背景 / 声音） ----------
KIND_BY_ROUTE = {
    'digital-humans': 'digital_human',
    'avatars': 'avatar',
    'backgrounds': 'background',
    'voices': 'voice',
    'knowledge-bases': 'knowledge_base',
    'resources': 'resource',
    'agents': 'agent',
    'client-versions': 'client_version',
}
_REQUIRED_BY_KIND = {'client_version': ('version', 'packageName')}
ID_PREFIX = {'digital_human': 'dh', 'avatar': 'av', 'background': 'bg', 'voice': 'vc',
             'knowledge_base': 'kb', 'doc_file': 'df', 'qa_pair': 'qa',
             'resource': 'res', 'agent': 'ag', 'client_version': 'ver'}


def _require_kind(route):
    kind = KIND_BY_ROUTE.get(route)
    if kind is None:
        return None, _error(404, '接口不存在')
    return kind, None


def _filtered_items(kind):
    items = _store().list_items(kind)
    for key, value in request.args.items():
        items = [item for item in items if key not in item or str(item[key]) == value]
    return items


@bp.get('/<route>')
@require_auth
def list_items(route):
    kind, err = _require_kind(route)
    if err:
        return err
    return jsonify(_filtered_items(kind))


@bp.post('/<route>')
@require_auth
def create_item(route):
    kind, err = _require_kind(route)
    if err:
        return err
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _error(400, '请求格式错误')
    for field in _REQUIRED_BY_KIND.get(kind, ('name',)):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            return _error(400, f'{field} 不能为空')
    item = dict(data)
    item['id'] = ID_PREFIX[kind] + '-' + str(int(time.time() * 1000))
    item.setdefault('status', 'enabled')
    item.setdefault('createdAt', time.strftime('%Y-%m-%d %H:%M:%S'))
    _store().put_item(kind, item)
    return jsonify(item)


@bp.put('/<route>/<item_id>')
@require_auth
def update_item(route, item_id):
    kind, err = _require_kind(route)
    if err:
        return err
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _error(400, '请求格式错误')
    patch = {key: value for key, value in data.items() if key not in ('id', 'createdAt')}
    updated = _store().update_item(kind, item_id, patch)
    if updated is None:
        return _error(404, '资源不存在')
    return jsonify(updated)


@bp.patch('/<route>/<item_id>/status')
@require_auth
def toggle_item_status(route, item_id):
    kind, err = _require_kind(route)
    if err:
        return err
    if _store().get_item(kind, item_id) is None:
        return _error(404, '资源不存在')
    status = (request.get_json(silent=True) or {}).get('status')
    if status not in ('enabled', 'disabled'):
        return _error(400, '状态不合法')
    return jsonify(_store().update_item(kind, item_id, {'status': status}))


@bp.delete('/<route>/<item_id>')
@require_auth
def delete_item(route, item_id):
    kind, err = _require_kind(route)
    if err:
        return err
    if not _store().delete_item(kind, item_id):
        return _error(404, '资源不存在')
    return jsonify({'result': 'successful'})


# ---------- 知识库子资源 ----------
def _kb_or_404(kb_id):
    kb = _store().get_item('knowledge_base', kb_id)
    if kb is None:
        return None, _error(404, '知识库不存在')
    return kb, None


def _sync_kb_count(kb_id):
    count = sum(1 for f in _store().list_items('doc_file') if f.get('kbId') == kb_id)
    count += sum(1 for q in _store().list_items('qa_pair') if q.get('kbId') == kb_id)
    _store().update_item('knowledge_base', kb_id, {'itemCount': count})


@bp.get('/knowledge-bases/<kb_id>/files')
@require_auth
def list_doc_files(kb_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    return jsonify([f for f in _store().list_items('doc_file') if f.get('kbId') == kb_id])


@bp.post('/knowledge-bases/<kb_id>/files')
@require_auth
def add_doc_file(kb_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get('fileName'), str) or not data['fileName'].strip():
        return _error(400, 'fileName 不能为空')
    item = dict(data)
    item['id'] = 'df-' + str(int(time.time() * 1000))
    item['kbId'] = kb_id
    item.setdefault('createdAt', time.strftime('%Y-%m-%d %H:%M:%S'))
    _store().put_item('doc_file', item)
    _sync_kb_count(kb_id)
    return jsonify(item)


@bp.delete('/knowledge-bases/<kb_id>/files/<file_id>')
@require_auth
def delete_doc_file(kb_id, file_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    item = _store().get_item('doc_file', file_id)
    if item is None or item.get('kbId') != kb_id:
        return _error(404, '文档不存在')
    _store().delete_item('doc_file', file_id)
    _sync_kb_count(kb_id)
    return jsonify({'result': 'successful'})


@bp.get('/knowledge-bases/<kb_id>/qa')
@require_auth
def list_qa_pairs(kb_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    return jsonify([q for q in _store().list_items('qa_pair') if q.get('kbId') == kb_id])


@bp.post('/knowledge-bases/<kb_id>/qa')
@require_auth
def add_qa_pair(kb_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _error(400, '请求格式错误')
    for field in ('question', 'answer'):
        if not isinstance(data.get(field), str) or not data[field].strip():
            return _error(400, f'{field} 不能为空')
    item = dict(data)
    item['id'] = 'qa-' + str(int(time.time() * 1000))
    item['kbId'] = kb_id
    item.setdefault('createdAt', time.strftime('%Y-%m-%d %H:%M:%S'))
    _store().put_item('qa_pair', item)
    _sync_kb_count(kb_id)
    return jsonify(item)


@bp.post('/knowledge-bases/<kb_id>/qa/batch-delete')
@require_auth
def batch_delete_qa_pairs(kb_id):
    _kb, err = _kb_or_404(kb_id)
    if err:
        return err
    data = request.get_json(silent=True) or {}
    ids = data.get('ids')
    if not isinstance(ids, list):
        return _error(400, 'ids 必须是数组')
    for qa_id in ids:
        item = _store().get_item('qa_pair', qa_id)
        if item is not None and item.get('kbId') == kb_id:
            _store().delete_item('qa_pair', qa_id)
    _sync_kb_count(kb_id)
    return jsonify({'result': 'successful'})
