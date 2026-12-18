# -*- coding: utf-8 -*-
"""Slice 4: 看板与客户端运行时契约测试（前端 dashboard.ts / clientRuntime.ts）。"""
import os
import tempfile
import unittest
from unittest import mock

from amber_api import create_app


class RuntimeApiTest(unittest.TestCase):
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

    def test_dashboard_requires_auth(self):
        for path in ('/api/dashboard/admin/overview', '/api/dashboard/usage-trend',
                     '/api/dashboard/admin/models', '/api/dashboard/admin/storage',
                     '/api/dashboard/user/workbench'):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 401)

    def test_admin_overview_has_all_contract_fields(self):
        res = self.client.get('/api/dashboard/admin/overview', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        for key in ('activeUserCount', 'activeDigitalHumanCount', 'docKnowledgeBaseCount',
                    'qaKnowledgeBaseCount', 'videoResourceCount', 'docResourceCount',
                    'model3dResourceCount', 'totalInteractions', 'todayNewInteractions'):
            self.assertIsInstance(body[key], int)
        self.assertEqual(body['docKnowledgeBaseCount'], 2)
        self.assertEqual(body['qaKnowledgeBaseCount'], 1)

    def test_usage_trend_returns_seven_points(self):
        res = self.client.get('/api/dashboard/usage-trend?range=day', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        points = res.get_json()
        self.assertEqual(len(points), 7)
        self.assertEqual(set(points[0]), {'date', 'interactions'})
        self.assertGreater(points[-1]['interactions'], 0)

    def test_model_runtime_has_three_categories(self):
        body = self.client.get('/api/dashboard/admin/models?range=7d', headers=self.headers).get_json()
        self.assertEqual([m['category'] for m in body], ['ASR', 'LLM', 'TTS'])
        self.assertIn('callCount', body[0])
        self.assertIn('successRate', body[0])

    def test_storage_and_workbench_shapes(self):
        storage = self.client.get('/api/dashboard/admin/storage', headers=self.headers).get_json()
        self.assertEqual(set(storage), {'totalGb', 'usedGb', 'freeGb', 'breakdown'})
        self.assertEqual(len(storage['breakdown']), 5)
        workbench = self.client.get('/api/dashboard/user/workbench', headers=self.headers).get_json()
        for key in ('myDigitalHumanCount', 'myAvatarCount', 'myBackgroundCount', 'myVoiceCount',
                    'myKnowledgeBaseCount', 'myResourceCount', 'totalInteractions',
                    'todayNewInteractions'):
            self.assertIsInstance(workbench[key], int)

    def test_client_hot_update_and_weather(self):
        hot = self.client.get('/api/client/hot-update', headers=self.headers).get_json()
        self.assertIs(hot['hasUpdate'], True)
        self.assertEqual(hot['latestVersion'], '1.2.0')
        self.assertIsInstance(hot['files'], list)
        weather = self.client.get('/api/client/weather', headers=self.headers)
        self.assertEqual(weather.status_code, 200)
        self.assertEqual(set(weather.get_json()),
                         {'city', 'temperature', 'condition', 'icon', 'updatedAt'})

    def test_chat_uses_qa_answer_without_llm_call(self):
        with mock.patch('amber_api.routes.llm_chat', side_effect=AssertionError('不应调用 LLM')):
            res = self.client.post('/api/client/chat', headers=self.headers, json={
                'digitalHumanId': 'dh-1', 'question': '如何唤醒数字人进行对话？', 'history': [],
            })
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        body = res.get_json()
        self.assertEqual(body['source'], 'knowledge_base')
        self.assertIn('你好小珀', body['replyText'])

    def test_chat_calls_llm_and_returns_contract_shape(self):
        with mock.patch('amber_api.routes.llm_chat', return_value='这是后端返回的回答。') as llm:
            res = self.client.post('/api/client/chat', headers=self.headers, json={
                'digitalHumanId': 'dh-1', 'question': '今天天气如何？',
                'history': [{'role': 'user', 'content': '你好'}, {'role': 'assistant', 'content': '您好'}],
            })
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        body = res.get_json()
        self.assertEqual(body['replyText'], '这是后端返回的回答。')
        self.assertEqual(body['source'], 'llm')
        self.assertIsInstance(body['matchedResources'], list)
        messages = llm.call_args.args[0]
        self.assertEqual(messages[0]['role'], 'system')
        self.assertEqual(messages[-1]['content'], '今天天气如何？')

    def test_chat_truncates_reply_and_matches_resources(self):
        long_reply = '很长' * 150
        with mock.patch('amber_api.routes.llm_chat', return_value=long_reply):
            res = self.client.post('/api/client/chat', headers=self.headers, json={
                'digitalHumanId': 'dh-1', 'question': '介绍一下展厅宣传', 'history': [],
            })
        body = res.get_json()
        self.assertLessEqual(len(body['replyText']), 200)
        self.assertIn('res-1', [r['id'] for r in body['matchedResources']])

    def test_chat_validates_input_and_records_interaction(self):
        self.assertEqual(self.client.post('/api/client/chat', headers=self.headers,
                                          json={'digitalHumanId': 'missing', 'question': 'hi'}).status_code, 404)
        self.assertEqual(self.client.post('/api/client/chat', headers=self.headers,
                                          json={'digitalHumanId': 'dh-1', 'question': ''}).status_code, 400)
        before = self.app.extensions['amber_store'].count_interactions()
        with mock.patch('amber_api.routes.llm_chat', return_value='回答'):
            self.client.post('/api/client/chat', headers=self.headers,
                             json={'digitalHumanId': 'dh-1', 'question': '新问题', 'history': []})
        self.assertEqual(self.app.extensions['amber_store'].count_interactions(), before + 1)

    def test_chat_requires_auth(self):
        res = self.client.post('/api/client/chat', json={'digitalHumanId': 'dh-1', 'question': 'hi'})
        self.assertEqual(res.status_code, 401)


if __name__ == '__main__':
    unittest.main()
