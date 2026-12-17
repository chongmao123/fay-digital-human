import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { InboxOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Popconfirm, Space, Table, Tag, Typography, Upload, message } from 'antd';
import { clientVersionsApi } from '@/api/agents';
import type { ClientVersionItem } from '@/types/digitalHuman';

/**
 * 对应技术方案 5.10 客户端管理（仅管理员）：
 * 管理客户端热更新资源包与版本号，客户端默认使用最高版本
 */
export const ClientVersionPage: React.FC = () => {
  const qc = useQueryClient();
  const [msgApi, contextHolder] = message.useMessage();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientVersionItem | null>(null);
  const [form] = Form.useForm<{ version: string; packageName: string; fileSizeMb: number; releaseNotes?: string }>();

  const { data: list = [], isLoading } = useQuery({
    queryKey: ['clientVersions'],
    queryFn: clientVersionsApi.list,
  });

  const saveMutation = useMutation({
    mutationFn: (values: { version: string; packageName: string; fileSizeMb: number; releaseNotes?: string }) =>
      editing ? clientVersionsApi.update(editing.id, values) : clientVersionsApi.create(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clientVersions'] });
      msgApi.success('客户端版本保存成功');
      setModalOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: clientVersionsApi.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clientVersions'] });
      msgApi.success('已删除版本');
    },
  });

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {contextHolder}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          客户端热更新管理
        </Typography.Title>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditing(null);
            form.resetFields();
            form.setFieldsValue({ fileSizeMb: 120, packageName: 'amber-client-patch.zip' });
            setModalOpen(true);
          }}
        >
          添加客户端版本
        </Button>
      </div>

      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={list}
        columns={[
          { title: '版本号', dataIndex: 'version', render: (v) => <Tag color="blue">v{v}</Tag> },
          { title: '资源包文件', dataIndex: 'packageName' },
          { title: '大小', dataIndex: 'fileSizeMb', render: (v) => `${v} MB` },
          { title: '更新说明', dataIndex: 'releaseNotes' },
          { title: '发布时间', dataIndex: 'createdAt' },
          {
            title: '操作',
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    setEditing(record);
                    form.setFieldsValue(record);
                    setModalOpen(true);
                  }}
                >
                  编辑
                </Button>
                <Popconfirm title="确认删除该版本？" onConfirm={() => deleteMutation.mutate(record.id)}>
                  <Button size="small" type="link" danger>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        title={editing ? '编辑客户端版本' : '添加客户端版本'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          <Form.Item name="version" label="版本号" rules={[{ required: true }]}>
            <Input placeholder="例如：1.3.0" />
          </Form.Item>
          <Form.Item label="资源包文件">
            <Upload.Dragger
              accept=".zip"
              maxCount={1}
              beforeUpload={(file) => {
                form.setFieldsValue({
                  packageName: file.name,
                  fileSizeMb: Number((file.size / (1024 * 1024)).toFixed(2)) || 10,
                });
                return false;
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽上传客户端热更新资源包（zip）</p>
            </Upload.Dragger>
          </Form.Item>
          <Form.Item name="packageName" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="fileSizeMb" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="releaseNotes" label="更新说明">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
