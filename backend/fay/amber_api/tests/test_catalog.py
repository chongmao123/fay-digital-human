# -*- coding: utf-8 -*-
"""Slice 2: 数字人/形象/背景/声音 CRUD 契约测试（前端 digitalHuman.ts + assets.ts）。"""
import os
import tempfile
import unittest

from amber_api import create_app

_DH = {
    'ownerType': 'system', 'ownerUsername': '系统管理员', 'previewUrl': '', 'name': '新建数字人',
    'persona': '你是一名助手。', 'avatarId': 'av-1', 'backgroundId': 'bg-1', 'voiceId': 'vc-1',
    'speechRate': 1.0, 'pitch': 1.0, 'knowledgeBaseIds': [],
    'wakeWords': [{'word': '你好', 'sensitivity': 80}], 'interruptWords': [],
    'greetings': ['您好'], 'waitingPhrases': [],
    'lectureMode': {'enabled': False, 'content': '', 'triggerWords': [], 'closeWords': []},
}
_AVATAR = {'ownerType': 'system', 'ownerUsername': '系统管理员', 'previewUrl': '', 'name': '新形象',
           'fileUrl': '/assets/new.zip', 'version': '1.0.0'}
_BG = {'ownerType': 'system', 'ownerUsername': '系统管理员', 'previewUrl': '', 'name': '新背景',
       'sceneType': 'image', 'fileUrl': '/assets/bg.zip', 'version': '1.0.0'}
_VOICE = {'ownerType': 'system', 'ownerUsername': '系统管理员', 'previewUrl': '', 'name': '新声音',
          'sourceType': 'upload', 'sampleText': '您好'}

SPECS = [
    ('digital-humans', 'dh-1', _DH),
    ('avatars', 'av-1', _AVATAR),
    ('backgrounds', 'bg-1', _BG),
    ('voices', 'vc-1', _VOICE),
]


class CatalogApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app(db_path=os.path.join(self.tmp.name, 'amber.db'))
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()
        res = self.client.post('/api/auth/login', json={'account': 'admin', 'password': 'admin123'})
        self.headers = {'Authorization': 'Bearer ' + res.get_json()['token']}

    def tearDown(self):
        self.app.extensions['amber_store'].close()
        self.tmp.cleanup()

    def test_list_requires_auth(self):
        for route, _seeded, _payload in SPECS:
            with self.subTest(route=route):
                self.assertEqual(self.client.get(f'/api/{route}').status_code, 401)

    def test_seeded_items_are_listed(self):
        for route, seeded, _payload in SPECS:
            with self.subTest(route=route):
                res = self.client.get(f'/api/{route}', headers=self.headers)
                self.assertEqual(res.status_code, 200)
                self.assertIn(seeded, [item['id'] for item in res.get_json()])

    def test_create_update_toggle_and_delete(self):
        for route, _seeded, payload in SPECS:
            with self.subTest(route=route):
                res = self.client.post(f'/api/{route}', headers=self.headers, json=payload)
                self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
                created = res.get_json()
                self.assertTrue(created['id'])
                self.assertEqual(created['status'], 'enabled')
                self.assertTrue(created['createdAt'])

                item_id = created['id']
                res = self.client.put(f'/api/{route}/{item_id}', headers=self.headers,
                                      json={'name': '改名后'})
                self.assertEqual(res.status_code, 200)
                self.assertEqual(res.get_json()['name'], '改名后')
                self.assertEqual(res.get_json()['id'], item_id)

                res = self.client.patch(f'/api/{route}/{item_id}/status', headers=self.headers,
                                        json={'status': 'disabled'})
                self.assertEqual(res.status_code, 200)
                listed = self.client.get(f'/api/{route}', headers=self.headers).get_json()
                self.assertEqual(next(i for i in listed if i['id'] == item_id)['status'], 'disabled')

                self.assertEqual(self.client.delete(f'/api/{route}/{item_id}', headers=self.headers).status_code, 200)
                self.assertNotIn(item_id, [i['id'] for i in
                                           self.client.get(f'/api/{route}', headers=self.headers).get_json()])

    def test_missing_item_returns_404_and_bad_status_returns_400(self):
        for route, _seeded, _payload in SPECS:
            with self.subTest(route=route):
                self.assertEqual(self.client.put(f'/api/{route}/missing', headers=self.headers,
                                                 json={'name': 'x'}).status_code, 404)
                self.assertEqual(self.client.patch('/api/avatars/missing/status', headers=self.headers,
                                                   json={'status': 'bad'}).status_code, 404)
                self.assertEqual(self.client.patch(f'/api/{route}/missing/status', headers=self.headers,
                                                   json={'status': 'bad'}).status_code, 404)

    def test_invalid_status_value_returns_400(self):
        res = self.client.patch('/api/avatars/av-1/status', headers=self.headers, json={'status': 'bad'})
        self.assertEqual(res.status_code, 400)


if __name__ == '__main__':
    unittest.main()
