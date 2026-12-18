# -*- coding: utf-8 -*-
"""Slice 1: 鉴权与用户接口契约测试（前端 src/api/auth.ts）。"""
import os
import tempfile
import time
import unittest

from amber_api import Store, create_app


class AuthApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp.name, 'amber.db')
        self.app = create_app(db_path=self.db_path)
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    def tearDown(self):
        self.app.extensions['amber_store'].close()
        self.tmp.cleanup()

    def admin_headers(self):
        res = self.client.post('/api/auth/login', json={'account': 'admin', 'password': 'admin123'})
        self.assertEqual(res.status_code, 200)
        return {'Authorization': 'Bearer ' + res.get_json()['token']}

    def test_admin_login_returns_session_without_password_hash(self):
        res = self.client.post('/api/auth/login', json={'account': 'admin', 'password': 'admin123'})
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body['token'])
        self.assertEqual(body['user']['account'], 'admin')
        self.assertEqual(body['user']['role'], 'admin')
        self.assertTrue(body['user']['permissions'])
        self.assertNotIn('password', body['user'])
        self.assertNotIn('passwordHash', body['user'])
        self.assertNotIn('weatherApiKey', body['user'])
        self.assertGreater(body['expiresAt'], time.time() * 1000)

    def test_wrong_password_returns_401(self):
        res = self.client.post('/api/auth/login', json={'account': 'admin', 'password': 'wrong'})
        self.assertEqual(res.status_code, 401)
        self.assertIn('message', res.get_json())

    def test_missing_credentials_return_400(self):
        for payload in ({'account': '', 'password': 'x'}, {'account': 'admin', 'password': ''}):
            res = self.client.post('/api/auth/login', json=payload)
            self.assertEqual(res.status_code, 400)

    def test_disabled_user_cannot_login(self):
        store = Store(self.db_path)
        store.set_user_status('u-demo', 'disabled')
        store.close()
        res = self.client.post('/api/auth/login', json={'account': 'teacher01', 'password': 'admin123'})
        self.assertEqual(res.status_code, 403)

    def test_me_requires_valid_token(self):
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)
        res = self.client.get('/api/auth/me', headers={'Authorization': 'Bearer bogus'})
        self.assertEqual(res.status_code, 401)
        res = self.client.get('/api/auth/me', headers=self.admin_headers())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()['account'], 'admin')

    def test_expired_token_returns_401(self):
        headers = self.admin_headers()
        store = Store(self.db_path)
        store.expire_all_sessions()
        store.close()
        self.assertEqual(self.client.get('/api/auth/me', headers=headers).status_code, 401)

    def test_logout_invalidates_token(self):
        headers = self.admin_headers()
        self.assertEqual(self.client.post('/api/auth/logout', headers=headers).status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me', headers=headers).status_code, 401)

    def test_only_admin_can_list_users(self):
        res = self.client.post('/api/auth/login', json={'account': 'teacher01', 'password': 'admin123'})
        user_headers = {'Authorization': 'Bearer ' + res.get_json()['token']}
        self.assertEqual(self.client.get('/api/users', headers=user_headers).status_code, 403)
        res = self.client.get('/api/users', headers=self.admin_headers())
        self.assertEqual(res.status_code, 200)
        self.assertGreaterEqual(len(res.get_json()), 2)

    def test_admin_can_create_update_disable_and_delete_user(self):
        headers = self.admin_headers()
        res = self.client.post('/api/users', headers=headers, json={
            'username': '测试用户', 'account': 'tester01', 'password': 'secret123',
            'role': 'user', 'permissions': ['digital_human'], 'weatherCityCode': '101010100',
            'weatherApiKey': 'dont-leak-me',
        })
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        created = res.get_json()
        self.assertEqual(created['account'], 'tester01')
        self.assertTrue(created['weatherApiKeyConfigured'])
        self.assertNotIn('weatherApiKey', created)
        self.assertNotIn('password', created)

        login = self.client.post('/api/auth/login', json={'account': 'tester01', 'password': 'secret123'})
        self.assertEqual(login.status_code, 200)

        res = self.client.patch(f"/api/users/{created['id']}/status", headers=headers, json={'status': 'disabled'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            self.client.post('/api/auth/login', json={'account': 'tester01', 'password': 'secret123'}).status_code,
            403,
        )

        res = self.client.put(f"/api/users/{created['id']}", headers=headers, json={
            'username': '改名用户', 'password': 'newsecret456',
        })
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()['username'], '改名用户')
        self.client.patch(f"/api/users/{created['id']}/status", headers=headers, json={'status': 'enabled'})
        self.assertEqual(
            self.client.post('/api/auth/login', json={'account': 'tester01', 'password': 'newsecret456'}).status_code,
            200,
        )

        self.assertEqual(self.client.delete(f"/api/users/{created['id']}", headers=headers).status_code, 200)
        self.assertEqual(
            self.client.post('/api/auth/login', json={'account': 'tester01', 'password': 'newsecret456'}).status_code,
            401,
        )


if __name__ == '__main__':
    unittest.main()
