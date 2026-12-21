# -*- coding: utf-8 -*-
"""Web 3D 数字人驱动信号：后端契约测试。"""
import os
import tempfile
import unittest
from unittest import mock

from amber_api import create_app
from core.drive_signals import build_drive_signals


class DriveSignalsTest(unittest.TestCase):
    def test_text_visemes_are_ordered_and_normalized(self):
        drive = build_drive_signals('你好，欢迎回来！')
        steps = drive['visemes']
        self.assertGreater(len(steps), 0)
        self.assertEqual(drive['source'], 'text')
        self.assertGreater(drive['durationMs'], 0)
        for step in steps:
            self.assertGreaterEqual(step['startMs'], 0)
            self.assertLessEqual(step['opening'], 1)
            self.assertLessEqual(step['rounding'], 1)
        self.assertGreater(steps[1]['startMs'], steps[0]['startMs'])

    def test_emotion_and_action_come_from_backend_rules(self):
        drive = build_drive_signals('太好了，欢迎回来！')
        self.assertEqual(drive['emotion'], 2.0)
        self.assertEqual(drive['action']['code'], 'greeting.welcome')

    def test_chat_returns_drive_block(self):
        tmp = tempfile.TemporaryDirectory()
        app = create_app(db_path=os.path.join(tmp.name, 'amber.db'))
        app.config['TESTING'] = True
        client = app.test_client()
        try:
            res = client.post('/api/auth/login', json={'account': 'admin', 'password': '123456'})
            headers = {'Authorization': 'Bearer ' + res.get_json()['token']}
            with mock.patch('amber_api.routes.llm_chat', return_value='太好了，欢迎回来！'):
                response = client.post('/api/client/chat', headers=headers, json={
                    'digitalHumanId': 'dh-1', 'question': '你好', 'history': [],
                })
            self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
            drive = response.get_json()['drive']
            self.assertIn('visemes', drive)
            self.assertGreater(len(drive['visemes']), 0)
            self.assertEqual(drive['action']['code'], 'greeting.welcome')
        finally:
            app.extensions['amber_store'].close()
            tmp.cleanup()


if __name__ == '__main__':
    unittest.main()
