import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { InboxOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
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
import { agentsApi } from '@/api/agents';
import { authApi } from '@/api/auth';
import { useAuth } from '@/contexts/AuthContext';
import type { AgentItem, EnableStatus, ScopeOwner } from '@/types/digitalHuman';

interface AgentFormValues {
  ownerUserId?: string;
  name: string;
  description?: string;
  persona: string;
  greeting: string;
}

/**
 * 对应技术方案 5.9 & 6.8 智能体管理（二期）
 */
export const AgentManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgentItem | null>(null);
  const [trainTarget, setTrainTarget] = useState<AgentItem | null>(null);
  const [form] = Form.useForm<AgentFormValues>();

  const { data: list = [], isLoading } = useQuery({ queryKey: ['agents'], queryFn: agentsApi.list });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
    enabled: isAdmin,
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

  const saveMutation = useMutation({
    mutationFn: async (values: AgentFormValues) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const payload = {
        ownerType: isAdmin ? activeTab : ('user' as const),
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        description: values.description,
        persona: values.persona,
        greeting: values.greeting,
      };
      if (editing) return agentsApi.update(editing.id, payload);
      return agentsApi.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agents'] });
      msgApi.success('智能体保存成功');
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnableStatus }) => agentsApi.toggleStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: agentsApi.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agents'] });
      msgApi.success('已删除智能体');
    },
  });

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<AgentItem> = [
    { title: '智能体名称', dataIndex: 'name' },
    { title: '描述', dataIndex: 'description', ellipsis: true },
    { title: '训练文件数', dataIndex: 'trainingFilesCount' },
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
      width: 260,
      render: (_, record) => {
        const editable = isAdmin || record.ownerType === 'user';
        return (
          <Space>
            {editable && (
              <>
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
                <Button size="small" type="link" onClick={() => setTrainTarget(record)}>
                  学习训练
                </Button>
              </>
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
              <Popconfirm title="确认删除该智能体？" onConfirm={() => deleteMutation.mutate(record.id)}>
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
          智能体管理（二期）
        </Typography.Title>
        {canAddInCurrentTab && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditing(null);
              form.resetFields();
              setModalOpen(true);
            }}
          >
            添加智能体
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? '系统智能体' : '公共智能体' },
          { key: 'user', label: isAdmin ? '用户智能体' : '我的智能体' },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="按智能体名称查询"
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
        open={modalOpen}
        title={editing ? '编辑智能体' : '添加智能体'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
      >
        <Form<AgentFormValues> form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true }]}>
              <Select options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))} />
            </Form.Item>
          )}
          <Form.Item name="name" label="智能体名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input />
          </Form.Item>
          <Form.Item name="persona" label="设定" rules={[{ required: true }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="greeting" label="开场白" rules={[{ required: true }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(trainTarget)}
        title={`学习训练 — ${trainTarget?.name}`}
        onCancel={() => setTrainTarget(null)}
        onOk={() => {
          if (trainTarget) {
            void agentsApi
              .update(trainTarget.id, { trainingFilesCount: trainTarget.trainingFilesCount + 1 })
              .then(() => {
                qc.invalidateQueries({ queryKey: ['agents'] });
                msgApi.success('训练文件已添加并触发训练');
                setTrainTarget(null);
              });
          }
        }}
      >
        <Upload.Dragger
          accept=".doc,.docx,.pdf,.txt,.md,.markdown"
          beforeUpload={(file) => {
            if (file.size > 15 * 1024 * 1024) {
              msgApi.error('每个训练文件不超过15MB');
              return Upload.LIST_IGNORE;
            }
            return false;
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽上传训练文件（doc / docx / pdf / txt / markdown，不超过 15MB）</p>
        </Upload.Dragger>
      </Modal>
    </Space>
  );
};
