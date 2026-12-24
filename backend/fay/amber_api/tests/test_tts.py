# -*- coding: utf-8 -*-
"""客户端 TTS 语音接口契约测试（mock edge-tts，不访问网络）。"""
import os
import tempfile
import unittest
from unittest import mock

from amber_api import create_app
from amber_api import routes


class TtsApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app(db_path=os.path.join(self.tmp.name, 'amber.db'))
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()
        res = self.client.post('/api/auth/login', json={'account': 'admin', 'password': '123456'})
        self.headers = {'Authorization': 'Bearer ' + res.get_json()['token']}
        routes._TTS_CACHE.clear()

    def tearDown(self):
        self.app.extensions['amber_store'].close()
        self.tmp.cleanup()

    def test_voices_requires_auth(self):
        self.assertEqual(self.client.get('/api/client/tts/voices').status_code, 401)

    def test_voices_lists_xiaoxiao_default(self):
        res = self.client.get('/api/client/tts/voices', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertEqual(body['defaultVoice'], 'zh-CN-XiaoxiaoNeural')
        ids = [v['id'] for v in body['voices']]
        self.assertIn('zh-CN-XiaoxiaoNeural', ids)
        self.assertIn('zh-CN-YunxiNeural', ids)
        self.assertEqual(len(ids), len(set(ids)))

    def test_synthesize_rejects_bad_input(self):
        cases = [
            ({'text': '', 'voice': 'zh-CN-XiaoxiaoNeural'}, 400),
            ({'text': '你好', 'voice': 'bad-voice'}, 400),
            ({'text': 'x' * 1001, 'voice': 'zh-CN-XiaoxiaoNeural'}, 400),
        ]
        for payload, status in cases:
            with self.subTest(payload=payload):
                res = self.client.post('/api/client/tts', headers=self.headers, json=payload)
                self.assertEqual(res.status_code, status)

    def test_synthesize_returns_mp3_and_caches(self):
        with mock.patch.object(routes, '_edge_synthesize', new=mock.AsyncMock(return_value=b'ID3fake')) as fake:
            res = self.client.post('/api/client/tts', headers=self.headers,
                                   json={'text': '你好', 'voice': 'zh-CN-XiaoxiaoNeural'})
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.mimetype, 'audio/mpeg')
            self.assertEqual(res.data, b'ID3fake')
            again = self.client.post('/api/client/tts', headers=self.headers,
                                     json={'text': '你好', 'voice': 'zh-CN-XiaoxiaoNeural'})
            self.assertEqual(again.status_code, 200)
            self.assertEqual(fake.await_count, 1)

    def test_synthesize_upstream_failure_returns_502(self):
        with mock.patch.object(routes, '_edge_synthesize', new=mock.AsyncMock(side_effect=RuntimeError('offline'))):
            res = self.client.post('/api/client/tts', headers=self.headers,
                                   json={'text': '你好', 'voice': 'zh-CN-XiaoxiaoNeural'})
            self.assertEqual(res.status_code, 502)

    def test_synthesize_rate_is_clamped_and_voice_whitelisted(self):
        seen = {}

        async def fake(text, voice, rate):
            seen['rate'] = rate
            seen['voice'] = voice
            return b'ID3fake'

        with mock.patch.object(routes, '_edge_synthesize', new=fake):
            res = self.client.post('/api/client/tts', headers=self.headers,
                                   json={'text': '你好', 'voice': 'zh-CN-YunxiNeural', 'rate': 9})
            self.assertEqual(res.status_code, 200)
            self.assertEqual(seen['voice'], 'zh-CN-YunxiNeural')
            self.assertEqual(seen['rate'], '+100%')


if __name__ == '__main__':
    unittest.main()
