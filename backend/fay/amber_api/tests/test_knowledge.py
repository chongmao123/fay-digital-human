# -*- coding: utf-8 -*-
"""Slice 3: 知识库/资源/智能体/客户端版本契约测试（前端 knowledge.ts / resources.ts / agents.ts）。"""
import os
import tempfile
import unittest

from amber_api import create_app

_KB = {'kbType': 'doc', 'ownerType': 'system', 'ownerUsername': '系统管理员',
       'previewUrl': '', 'name': '新建知识库', 'description': '测试', 'itemCount': 0}
_RESOURCE = {'resourceType': 'video', 'ownerType': 'system', 'ownerUsername': '系统管理员',
             'previewUrl': '', 'name': '新资源', 'keywords': ['测试'], 'digitalHumanExplain': False,
             'fileUrl': '/mock/a.mp4', 'fileFormat': 'mp4', 'fileSizeMb': 1.0}
_AGENT = {'ownerType': 'system', 'ownerUsername': '系统管理员', 'previewUrl': '', 'name': '新智能体',
          'persona': '测试', 'greeting': '您好'}


class KnowledgeApiTest(unittest.TestCase):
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

    def test_kb_filter_by_type(self):
        doc = self.client.get('/api/knowledge-bases?kbType=doc', headers=self.headers).get_json()
        qa = self.client.get('/api/knowledge-bases?kbType=qa', headers=self.headers).get_json()
        self.assertEqual([k['id'] for k in doc], ['kb-1', 'kb-3'])
        self.assertEqual([k['id'] for k in qa], ['kb-2'])

    def test_resource_filter_by_type(self):
        videos = self.client.get('/api/resources?resourceType=video', headers=self.headers).get_json()
        self.assertEqual([r['id'] for r in videos], ['res-1'])

    def test_agents_and_versions_are_listed(self):
        self.assertEqual([a['id'] for a in self.client.get('/api/agents', headers=self.headers).get_json()], ['ag-1'])
        self.assertEqual([v['id'] for v in self.client.get('/api/client-versions', headers=self.headers).get_json()],
                         ['ver-1', 'ver-2'])

    def test_client_version_can_be_created_without_name(self):
        res = self.client.post('/api/client-versions', headers=self.headers, json={
            'version': '2.0.0', 'packageName': 'amber-client-v2.0.0.zip',
            'fileSizeMb': 150.2, 'releaseNotes': '测试版本',
        })
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        body = res.get_json()
        self.assertEqual(body['version'], '2.0.0')
        self.assertTrue(body['id'].startswith('ver-'))

    def test_create_update_toggle_delete_for_new_kinds(self):
        for route, payload in (('knowledge-bases', _KB), ('resources', _RESOURCE), ('agents', _AGENT)):
            with self.subTest(route=route):
                res = self.client.post(f'/api/{route}', headers=self.headers, json=payload)
                self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
                item_id = res.get_json()['id']
                self.assertEqual(self.client.put(f'/api/{route}/{item_id}', headers=self.headers,
                                                 json={'name': '改后'}).get_json()['name'], '改后')
                self.assertEqual(self.client.patch(f'/api/{route}/{item_id}/status', headers=self.headers,
                                                   json={'status': 'disabled'}).get_json()['status'], 'disabled')
                self.assertEqual(self.client.delete(f'/api/{route}/{item_id}', headers=self.headers).status_code, 200)

    def test_doc_files_lifecycle_updates_item_count(self):
        res = self.client.post('/api/knowledge-bases/kb-1/files', headers=self.headers, json={
            'fileName': '新文档.pdf', 'fileFormat': 'pdf', 'fileSizeMb': 1.2,
        })
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        file_id = res.get_json()['id']
        self.assertEqual(res.get_json()['kbId'], 'kb-1')
        files = self.client.get('/api/knowledge-bases/kb-1/files', headers=self.headers).get_json()
        self.assertIn(file_id, [f['id'] for f in files])
        kb = next(k for k in self.client.get('/api/knowledge-bases?kbType=doc', headers=self.headers).get_json()
                  if k['id'] == 'kb-1')
        self.assertEqual(kb['itemCount'], 3)
        self.assertEqual(self.client.delete(f'/api/knowledge-bases/kb-1/files/{file_id}',
                                            headers=self.headers).status_code, 200)
        kb = next(k for k in self.client.get('/api/knowledge-bases?kbType=doc', headers=self.headers).get_json()
                  if k['id'] == 'kb-1')
        self.assertEqual(kb['itemCount'], 2)

    def test_qa_pairs_lifecycle_and_batch_delete(self):
        added = []
        for idx in range(2):
            res = self.client.post('/api/knowledge-bases/kb-2/qa', headers=self.headers, json={
                'question': f'问题{idx}', 'answer': f'答案{idx}',
            })
            self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
            added.append(res.get_json()['id'])
        qas = self.client.get('/api/knowledge-bases/kb-2/qa', headers=self.headers).get_json()
        self.assertTrue(set(added).issubset({q['id'] for q in qas}))
        res = self.client.post('/api/knowledge-bases/kb-2/qa/batch-delete', headers=self.headers,
                               json={'ids': added})
        self.assertEqual(res.status_code, 200)
        remaining = {q['id'] for q in self.client.get('/api/knowledge-bases/kb-2/qa', headers=self.headers).get_json()}
        self.assertFalse(set(added) & remaining)

    def test_subresources_require_existing_kb(self):
        self.assertEqual(self.client.get('/api/knowledge-bases/missing/files', headers=self.headers).status_code, 404)
        self.assertEqual(self.client.post('/api/knowledge-bases/missing/qa', headers=self.headers,
                                          json={'question': 'q', 'answer': 'a'}).status_code, 404)


if __name__ == '__main__':
    unittest.main()
