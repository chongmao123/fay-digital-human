import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DeleteOutlined,
  DownloadOutlined,
  InboxOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  Upload,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { knowledgeApi } from '@/api/knowledge';
import { authApi } from '@/api/auth';
import { useAuth } from '@/contexts/AuthContext';
import { canEditItem } from '@/utils/ownership';
import type { EnableStatus, KnowledgeBase, ScopeOwner } from '@/types/digitalHuman';

interface KnowledgeManagementPageProps {
  kbType: 'doc' | 'qa';
}

/**
 * 对应技术方案 5.7 & 6.6 知识库管理（文档知识库 & 问答知识库）
 */
export const KnowledgeManagementPage: React.FC<KnowledgeManagementPageProps> = ({ kbType }) => {
  const isDoc = kbType === 'doc';
  const titleLabel = isDoc ? '文档知识库' : '问答知识库';

  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const [kbModalOpen, setKbModalOpen] = useState(false);
  const [editingKb, setEditingKb] = useState<KnowledgeBase | null>(null);
  const [kbForm] = Form.useForm<{ ownerUserId?: string; name: string; description?: string }>();

  const [manageTarget, setManageTarget] = useState<KnowledgeBase | null>(null);
  const canEditContent = !!manageTarget && canEditItem(user, manageTarget);
  const [qaAddOpen, setQaAddOpen] = useState(false);
  const [qaForm] = Form.useForm<{ question: string; answer: string }>();
  const [selectedQaKeys, setSelectedQaKeys] = useState<React.Key[]>([]);

  const { data: list = [], isLoading } = useQuery({
    queryKey: ['kbs', kbType],
    queryFn: () => knowledgeApi.list(kbType),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
    enabled: isAdmin,
  });

  const { data: docFiles = [] } = useQuery({
    queryKey: ['kbDocFiles', manageTarget?.id],
    queryFn: () => knowledgeApi.listDocFiles(manageTarget!.id),
    enabled: Boolean(manageTarget && isDoc),
  });

  const { data: qaPairs = [] } = useQuery({
    queryKey: ['kbQaPairs', manageTarget?.id],
    queryFn: () => knowledgeApi.listQaPairs(manageTarget!.id),
    enabled: Boolean(manageTarget && !isDoc),
  });

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const uq = ownerFilter.trim().toLowerCase();
    return list.filter((item) => {
      if (item.ownerType !== activeTab) return false;
      if (!isAdmin && item.status === 'disabled') return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (isAdmin && uq && !item.ownerUsername.toLowerCase().includes(uq)) return false;
      return true;
    });
  }, [list, activeTab, isAdmin, keyword, ownerFilter]);

  const saveKbMutation = useMutation({
    mutationFn: async (values: { ownerUserId?: string; name: string; description?: string }) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const payload = {
        kbType,
        ownerType: isAdmin ? activeTab : ('user' as const),
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        description: values.description,
      };
      if (editingKb) return knowledgeApi.update(editingKb.id, payload);
      return knowledgeApi.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kbs', kbType] });
      msgApi.success('知识库保存成功');
      setKbModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnableStatus }) => knowledgeApi.toggleStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['kbs', kbType] }),
  });

  const deleteKbMutation = useMutation({
    mutationFn: knowledgeApi.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kbs', kbType] });
      msgApi.success('已删除知识库');
    },
  });

  const addFileMutation = useMutation({
    mutationFn: (file: { fileName: string; fileFormat: 'doc' | 'docx' | 'pdf' | 'txt' | 'markdown'; fileSizeMb: number }) =>
      knowledgeApi.addDocFile(manageTarget!.id, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kbDocFiles', manageTarget?.id] });
      qc.invalidateQueries({ queryKey: ['kbs', kbType] });
      msgApi.success('文件添加成功');
    },
  });

  const addQaMutation = useMutation({
    mutationFn: (vals: { question: string; answer: string }) => knowledgeApi.addQaPair(manageTarget!.id, vals),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kbQaPairs', manageTarget?.id] });
      qc.invalidateQueries({ queryKey: ['kbs', kbType] });
      setQaAddOpen(false);
      qaForm.resetFields();
      msgApi.success('问答对添加成功');
    },
  });

  const batchDeleteQaMutation = useMutation({
    mutationFn: (ids: string[]) => knowledgeApi.batchDeleteQaPairs(manageTarget!.id, ids),
    onSuccess: () => {
      setSelectedQaKeys([]);
      qc.invalidateQueries({ queryKey: ['kbQaPairs', manageTarget?.id] });
      qc.invalidateQueries({ queryKey: ['kbs', kbType] });
      msgApi.success('已批量删除选中问答');
    },
  });

  const downloadQaTemplate = () => {
    const csv = '\uFEFF问题,回答\n什么是琥珀AI数字人？,琥珀AI数字人是基于3D建模与AI语音交互的智能助手系统。\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '问答知识库导入模板.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<KnowledgeBase> = [
    { title: '知识库名称', dataIndex: 'name' },
    { title: isDoc ? '文件数量' : '问题数量', dataIndex: 'itemCount' },
    isAdmin
      ? { title: '用户名', dataIndex: 'ownerUsername' }
      : {
          title: '来源',
          dataIndex: 'ownerType',
          render: (v) => <Tag color={v === 'system' ? 'blue' : 'green'}>{v === 'system' ? '系统' : '我的'}</Tag>,
        },
    ...(isAdmin
      ? [
          {
            title: '状态',
            dataIndex: 'status',
            render: (s: string) => (
              <Tag color={s === 'enabled' ? 'success' : 'default'}>{s === 'enabled' ? '已启用' : '已禁用'}</Tag>
            ),
          },
        ]
      : []),
    {
      title: '操作',
      width: 280,
      render: (_, record) => {
        const editable = canEditItem(user, record);
        return (
          <Space>
            <Button size="small" type="link" onClick={() => setManageTarget(record)}>
              {editable ? '管理' : '查看'}{isDoc ? '文件' : '问答'}
            </Button>
            {editable && (
              <Button
                size="small"
                type="link"
                onClick={() => {
                  setEditingKb(record);
                  kbForm.setFieldsValue(record);
                  setKbModalOpen(true);
                }}
              >
                编辑
              </Button>
            )}
            {isAdmin && (
              <Button
                size="small"
                type="link"
                onClick={() =>
                  toggleMutation.mutate({
                    id: record.id,
                    status: record.status === 'enabled' ? 'disabled' : 'enabled',
                  })
                }
              >
                {record.status === 'enabled' ? '禁用' : '启用'}
              </Button>
            )}
            {editable && (
              <Popconfirm title="确认删除该知识库？" onConfirm={() => deleteKbMutation.mutate(record.id)}>
                <Button size="small" type="link" danger>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {contextHolder}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {titleLabel}
        </Typography.Title>
        {canAddInCurrentTab && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingKb(null);
              kbForm.resetFields();
              setKbModalOpen(true);
            }}
          >
            添加知识库
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? '系统知识库' : '公共知识库' },
          { key: 'user', label: isAdmin ? '用户知识库' : '我的知识库' },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={isDoc ? '按知识库名称查询' : '按知识库名称查询'}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ width: 220 }}
        />
        {isAdmin && (
          <Input
            allowClear
            placeholder="按用户名查询"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            style={{ width: 180 }}
          />
        )}
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            setKeyword('');
            setOwnerFilter('');
          }}
        >
          重置
        </Button>
      </Space>

      <Table rowKey="id" loading={isLoading} columns={columns} dataSource={filtered} />

      <Modal
        open={kbModalOpen}
        title={editingKb ? '编辑知识库' : '添加知识库'}
        onCancel={() => setKbModalOpen(false)}
        onOk={() => kbForm.submit()}
        confirmLoading={saveKbMutation.isPending}
      >
        <Form form={kbForm} layout="vertical" onFinish={(v) => saveKbMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true }]}>
              <Select options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))} />
            </Form.Item>
          )}
          <Form.Item name="name" label="知识库名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 管理文件 / 管理问答弹窗 */}
      <Modal
        open={Boolean(manageTarget)}
        onCancel={() => {
          setManageTarget(null);
          setSelectedQaKeys([]);
          setQaAddOpen(false);
          qaForm.resetFields();
        }}
        footer={null}
        width={760}
        title={`${manageTarget?.name} — ${isDoc ? '文件' : '问答'}${canEditContent ? '' : '（只读）'}`}
      >
        {manageTarget && isDoc && (
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            {canEditContent && <Upload.Dragger
              accept=".doc,.docx,.pdf,.txt,.md,.markdown"
              multiple
              showUploadList={false}
              beforeUpload={(file) => {
                if (file.size > 15 * 1024 * 1024) {
                  msgApi.error('单个文件不超过15MB');
                  return Upload.LIST_IGNORE;
                }
                const ext = (file.name.split('.').pop()?.toLowerCase() || 'pdf') as
                  | 'doc'
                  | 'docx'
                  | 'pdf'
                  | 'txt'
                  | 'markdown';
                addFileMutation.mutate({
                  fileName: file.name,
                  fileFormat: ext === ('md' as string) ? 'markdown' : ext,
                  fileSizeMb: Number((file.size / (1024 * 1024)).toFixed(2)) || 0.1,
                });
                return false;
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽文件上传（支持 doc, docx, pdf, txt, markdown，每个不超过 15MB）</p>
            </Upload.Dragger>}

            <Table
              rowKey="id"
              size="small"
              dataSource={docFiles}
              columns={[
                { title: '文件名', dataIndex: 'fileName' },
                { title: '格式', dataIndex: 'fileFormat', render: (v: string) => <Tag>{v.toUpperCase()}</Tag> },
                { title: '大小', dataIndex: 'fileSizeMb', render: (v) => `${v} MB` },
                { title: '上传时间', dataIndex: 'createdAt' },
              ]}
            />
          </Space>
        )}

        {manageTarget && !isDoc && (
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            {canEditContent && <Space wrap>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setQaAddOpen(true)}>
                添加问答
              </Button>
              <Button icon={<DownloadOutlined />} onClick={downloadQaTemplate}>
                下载批量导入模板
              </Button>
              <Button disabled title="尚未接入文件解析，请使用添加问答">批量导入（暂不可用）</Button>
              <Button
                danger
                icon={<DeleteOutlined />}
                disabled={selectedQaKeys.length === 0}
                onClick={() => batchDeleteQaMutation.mutate(selectedQaKeys as string[])}
              >
                批量删除 ({selectedQaKeys.length})
              </Button>
            </Space>}

            <Table
              rowKey="id"
              size="small"
              dataSource={qaPairs}
              rowSelection={canEditContent ? {
                selectedRowKeys: selectedQaKeys,
                onChange: setSelectedQaKeys,
              } : undefined}
              columns={[
                { title: '问题', dataIndex: 'question' },
                { title: '回答', dataIndex: 'answer', ellipsis: true },
                { title: '创建时间', dataIndex: 'createdAt', width: 170 },
              ]}
            />
          </Space>
        )}
      </Modal>

      <Modal
        open={canEditContent && qaAddOpen}
        title="添加问答"
        onCancel={() => setQaAddOpen(false)}
        onOk={() => qaForm.submit()}
      >
        <Form form={qaForm} layout="vertical" onFinish={(v) => addQaMutation.mutate(v)}>
          <Form.Item name="question" label="问题" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="answer" label="回答" rules={[{ required: true }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
