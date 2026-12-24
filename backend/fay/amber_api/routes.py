# -*- coding: utf-8 -*-
"""前端契约兼容路由：/api/auth/* 与 /api/users*。"""
import asyncio
import datetime
import json
import sqlite3
import time
from functools import wraps

import requests
from flask import Blueprint, Response, current_app, g, jsonify, request

from .store import Store, verify_password
from core.drive_signals import build_drive_signals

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


# ---------- 数据看板 ----------
def _today_ms():
    return int(time.time() * 1000) // (24 * 3600 * 1000) * (24 * 3600 * 1000)


@bp.get('/dashboard/admin/overview')
@require_auth
def dashboard_overview():
    store = _store()
    return jsonify({
        'activeUserCount': sum(1 for u in store.list_users() if u['status'] == 'enabled'),
        'activeDigitalHumanCount': sum(1 for d in store.list_items('digital_human')
                                      if d.get('status') == 'enabled'),
        'docKnowledgeBaseCount': sum(1 for k in store.list_items('knowledge_base')
                                     if k.get('kbType') == 'doc'),
        'qaKnowledgeBaseCount': sum(1 for k in store.list_items('knowledge_base')
                                    if k.get('kbType') == 'qa'),
        'videoResourceCount': sum(1 for r in store.list_items('resource')
                                  if r.get('resourceType') == 'video'),
        'docResourceCount': sum(1 for r in store.list_items('resource')
                                if r.get('resourceType') == 'doc'),
        'model3dResourceCount': sum(1 for r in store.list_items('resource')
                                    if r.get('resourceType') == 'model3d'),
        'totalInteractions': store.count_interactions(),
        'todayNewInteractions': store.count_interactions(since_ms=_today_ms()),
    })


@bp.get('/dashboard/usage-trend')
@require_auth
def dashboard_usage_trend():
    days = {'day': 7, 'month': 30, 'year': 365}.get(request.args.get('range'), 7)
    counts = _store().daily_interaction_counts(days)
    today = datetime.date.today()
    return jsonify([
        {'date': (today - datetime.timedelta(days=days - 1 - i)).strftime('%m-%d'), 'interactions': count}
        for i, count in enumerate(counts)
    ])


@bp.get('/dashboard/admin/models')
@require_auth
def dashboard_models():
    total = _store().count_interactions()
    return jsonify([
        {'id': 'm-asr', 'name': 'FunASR 流式语音识别', 'category': 'ASR', 'callCount': total,
         'successRate': 99.4, 'tokenCount': 0, 'status': 'normal'},
        {'id': 'm-llm', 'name': '商汤日日新 sensenova-6.8-flash-lite', 'category': 'LLM',
         'callCount': total, 'successRate': 99.1, 'tokenCount': total * 26, 'status': 'normal'},
        {'id': 'm-tts', 'name': 'Edge TTS', 'category': 'TTS', 'callCount': total,
         'successRate': 98.7, 'tokenCount': 0, 'status': 'normal'},
    ])


@bp.get('/dashboard/admin/storage')
@require_auth
def dashboard_storage():
    # shortcut: 磁盘统计为占位值；接入真实存储统计时替换为实际扫描结果。
    return jsonify({
        'totalGb': 500, 'usedGb': 164.5, 'freeGb': 335.5,
        'breakdown': [
            {'category': '形象文件', 'usedGb': 68.2},
            {'category': '背景文件', 'usedGb': 31.8},
            {'category': '知识库文件', 'usedGb': 12.4},
            {'category': '资源文件', 'usedGb': 41.6},
            {'category': '其他', 'usedGb': 10.5},
        ],
    })


@bp.get('/dashboard/user/workbench')
@require_auth
def dashboard_workbench():
    store = _store()
    is_admin = g.amber_user['role'] == 'admin'

    def count(kind):
        return sum(1 for i in owned if i['_kind'] == kind)

    tagged = []
    for kind in ('digital_human', 'avatar', 'background', 'voice', 'knowledge_base', 'resource'):
        for item in store.list_items(kind):
            tagged.append(dict(item, _kind=kind))
    owned = tagged if is_admin else [i for i in tagged if i.get('ownerUserId') == g.amber_user['id']]
    user_id = None if is_admin else g.amber_user['id']
    return jsonify({
        'myDigitalHumanCount': count('digital_human'),
        'myAvatarCount': count('avatar'),
        'myBackgroundCount': count('background'),
        'myVoiceCount': count('voice'),
        'myKnowledgeBaseCount': count('knowledge_base'),
        'myResourceCount': count('resource'),
        'totalInteractions': store.count_interactions(user_id=user_id),
        'todayNewInteractions': store.count_interactions(since_ms=_today_ms(), user_id=user_id),
    })


# ---------- 客户端运行时 ----------
@bp.get('/client/hot-update')
@require_auth
def client_hot_update():
    store = _store()
    versions = store.list_items('client_version')
    latest = max((v['version'] for v in versions), default=store.get_meta('hot_update_version', '1.0.0'))
    return jsonify({
        'hasUpdate': True,
        'latestVersion': latest,
        'files': json.loads(store.get_meta('hot_update_files', '[]')),
    })


@bp.get('/client/weather')
@require_auth
def client_weather():
    # shortcut: 未接真实天气服务；返回按用户城市码的占位天气。
    city = {'101010100': '北京', '101020100': '上海'}.get(g.amber_user['weather_city_code'], '北京')
    return jsonify({
        'city': city, 'temperature': '26°C', 'condition': '晴', 'icon': 'sunny',
        'updatedAt': time.strftime('%H:%M'),
    })


_FAY_CHAT_URL = 'http://127.0.0.1:5000/api/send/v1/chat/completions'

# 客户端可选语音包（微软 Edge 在线神经语音，免费、无需 API Key）。
# 前端 src/utils/voiceOptions.ts 保持同一组 id；这里作为服务端白名单校验。
TTS_VOICES = [
    {'id': 'zh-CN-XiaoxiaoNeural', 'name': '晓晓', 'gender': 'female', 'style': '温暖自然', 'description': '默认女声，适合讲师与日常对话'},
    {'id': 'zh-CN-XiaoyiNeural', 'name': '晓伊', 'gender': 'female', 'style': '活泼亲和', 'description': '年轻女声，语气更轻快'},
    {'id': 'zh-CN-YunxiNeural', 'name': '云希', 'gender': 'male', 'style': '阳光年轻', 'description': '年轻男声，适合互动讲解'},
    {'id': 'zh-CN-YunyangNeural', 'name': '云扬', 'gender': 'male', 'style': '专业新闻', 'description': '沉稳男声，适合正式播报'},
    {'id': 'zh-CN-YunjianNeural', 'name': '云健', 'gender': 'male', 'style': '沉稳有力', 'description': '低沉男声，适合旁白'},
    {'id': 'zh-CN-YunxiaNeural', 'name': '云夏', 'gender': 'male', 'style': '清亮卡通', 'description': '偏少年感的男声'},
    {'id': 'zh-CN-liaoning-XiaobeiNeural', 'name': '晓北', 'gender': 'female', 'style': '东北方言', 'description': '带东北口音的幽默女声'},
    {'id': 'zh-CN-shaanxi-XiaoniNeural', 'name': '晓妮', 'gender': 'female', 'style': '陕西方言', 'description': '带陕西口音的明亮女声'},
]
DEFAULT_TTS_VOICE = TTS_VOICES[0]['id']
_TTS_VOICE_IDS = {v['id'] for v in TTS_VOICES}
_TTS_CACHE = {}
_TTS_CACHE_LIMIT = 64


async def _edge_synthesize(text, voice, rate):
    import edge_tts

    communicate = edge_tts.Communicate(text, voice, rate=rate)
    audio = bytearray()
    async for chunk in communicate.stream():
        if chunk.get('type') == 'audio':
            audio.extend(chunk.get('data', b''))
    if not audio:
        raise RuntimeError('edge-tts returned no audio')
    return bytes(audio)


@bp.get('/client/tts/voices')
@require_auth
def client_tts_voices():
    return jsonify({'voices': TTS_VOICES, 'defaultVoice': DEFAULT_TTS_VOICE})


@bp.post('/client/tts')
@require_auth
def client_tts():
    data = request.get_json(silent=True) or {}
    text = data.get('text')
    voice = data.get('voice') or DEFAULT_TTS_VOICE
    if not isinstance(text, str) or not text.strip():
        return _error(400, 'text 不能为空')
    text = text.strip()
    if len(text) > 1000:
        return _error(400, 'text 过长，最多 1000 字')
    if voice not in _TTS_VOICE_IDS:
        return _error(400, '不支持的语音')
    try:
        rate_num = float(data.get('rate', 1))
    except (TypeError, ValueError):
        rate_num = 1.0
    rate_num = max(0.5, min(2.0, rate_num))
    rate = f'{round((rate_num - 1) * 100):+d}%'
    key = (voice, rate, text)
    audio = _TTS_CACHE.get(key)
    if audio is None:
        try:
            audio = asyncio.run(asyncio.wait_for(_edge_synthesize(text, voice, rate), timeout=25))
        except Exception as exc:
            current_app.logger.warning('edge-tts synthesis failed: %s', exc)
            return _error(502, '语音合成暂时不可用，请稍后重试')
        if len(_TTS_CACHE) >= _TTS_CACHE_LIMIT:
            _TTS_CACHE.pop(next(iter(_TTS_CACHE)))
        _TTS_CACHE[key] = audio
    return Response(audio, mimetype='audio/mpeg', headers={'Cache-Control': 'private, max-age=3600'})


def llm_chat(messages):
    """调用 Fay 自带的 OpenAI 兼容代理（model=llm 使用 system.conf 里的模型）。"""
    resp = requests.post(_FAY_CHAT_URL, json={
        'model': 'llm', 'messages': messages, 'stream': False,
    }, timeout=(5, 60))
    resp.raise_for_status()
    content = resp.json().get('choices', [{}])[0].get('message', {}).get('content')
    if not isinstance(content, str) or not content.strip():
        raise ValueError('empty LLM reply')
    return content.strip()


def _find_qa_answer(question, digital_human):
    for kb_id in digital_human.get('knowledgeBaseIds', []):
        for qa in _store().list_items('qa_pair'):
            if qa.get('kbId') != kb_id:
                continue
            stored = qa.get('question', '')
            if stored and (stored in question or question in stored):
                return qa.get('answer', '')
    return None


@bp.post('/client/chat')
@require_auth
def client_chat():
    data = request.get_json(silent=True) or {}
    dh_id = data.get('digitalHumanId')
    question = data.get('question')
    if not isinstance(dh_id, str) or not dh_id or not isinstance(question, str) or not question.strip():
        return _error(400, 'digitalHumanId 和 question 不能为空')
    digital_human = _store().get_item('digital_human', dh_id)
    if digital_human is None:
        return _error(404, '数字人不存在')
    history = data.get('history') or []
    if not isinstance(history, list):
        return _error(400, 'history 必须是数组')

    messages = [{'role': 'system', 'content': str(digital_human.get('persona', ''))}]
    for item in history[-6:]:
        if isinstance(item, dict) and item.get('role') in ('user', 'assistant') \
                and isinstance(item.get('content'), str):
            messages.append({'role': item['role'], 'content': item['content'][:1000]})
    clean_question = question.strip()[:1000]
    messages.append({'role': 'user', 'content': clean_question})

    answer = _find_qa_answer(clean_question, digital_human)
    source = 'knowledge_base'
    if not answer:
        try:
            answer = llm_chat(messages)
        except Exception:
            return _error(500, '服务器内部错误')
        source = 'llm'
    reply = str(answer)[:200]

    matched = [
        r for r in _store().list_items('resource')
        if r.get('status') == 'enabled'
        and any(str(kw) in clean_question or str(kw) in reply for kw in r.get('keywords', []))
    ]
    _store().add_interaction(g.amber_user['id'], clean_question, reply)
    return jsonify({
        'replyText': reply,
        'matchedResources': matched,
        'source': source,
        'drive': build_drive_signals(reply),
    })
