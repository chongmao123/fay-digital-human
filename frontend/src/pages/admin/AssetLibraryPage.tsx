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
import { assetsApi } from '@/api/assets';
import { authApi } from '@/api/auth';
import { useAuth } from '@/contexts/AuthContext';
import type { AvatarAsset, BackgroundAsset, EnableStatus, ScopeOwner } from '@/types/digitalHuman';

interface AssetLibraryPageProps {
  kind: 'avatar' | 'background';
}

interface AssetFormValues {
  ownerUserId?: string;
  name: string;
  description?: string;
  version: string;
  fileUrl: string;
  sceneType?: 'model' | 'image';
}

/**
 * 复用形象管理（5.4/6.3，zip/pak <=4GB）与背景管理（5.5/6.4，zip/pak <=500MB）
 */
export const AssetLibraryPage: React.FC<AssetLibraryPageProps> = ({ kind }) => {
  const isAvatar = kind === 'avatar';
  const label = isAvatar ? '形象' : '背景';
  const maxHint = isAvatar ? 'zip（内含pak，不超过4GB）' : 'zip（内含pak，不超过500MB）';

  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<(AvatarAsset | BackgroundAsset) | null>(null);
  const [form] = Form.useForm<AssetFormValues>();

  const queryKey = isAvatar ? ['avatars'] : ['backgrounds'];
  const { data: items = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => (isAvatar ? assetsApi.listAvatars() : assetsApi.listBackgrounds()),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
    enabled: isAdmin,
  });

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const uq = ownerFilter.trim().toLowerCase();
    return items.filter((item) => {
      if (item.ownerType !== activeTab) return false;
      if (!isAdmin && item.status === 'disabled') return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (isAdmin && uq && !item.ownerUsername.toLowerCase().includes(uq)) return false;
      return true;
    });
  }, [items, activeTab, isAdmin, keyword, ownerFilter]);

  const saveMutation = useMutation({
    mutationFn: async (values: AssetFormValues) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const common = {
        ownerType: isAdmin ? activeTab : ('user' as const),
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        description: values.description,
        fileUrl: values.fileUrl || `/assets/${kind}/${values.name}.zip`,
        version: values.version,
      };
      if (editing) {
        return isAvatar
          ? assetsApi.updateAvatar(editing.id, common)
          : assetsApi.updateBackground(editing.id, { ...common, sceneType: values.sceneType });
      }
      return isAvatar
        ? assetsApi.createAvatar(common)
        : assetsApi.createBackground({ ...common, sceneType: values.sceneType || 'model' });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      msgApi.success(`${label}保存成功`);
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnableStatus }) =>
      isAvatar ? assetsApi.toggleAvatarStatus(id, status) : assetsApi.toggleBackgroundStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => (isAvatar ? assetsApi.deleteAvatar(id) : assetsApi.deleteBackground(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      msgApi.success(`已删除${label}`);
    },
  });

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<AvatarAsset | BackgroundAsset> = [
    {
      title: `${label}名称`,
      dataIndex: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
    },
    { title: '描述', dataIndex: 'description', ellipsis: true },
    { title: '版本号', dataIndex: 'version', render: (v) => <Tag color="geekblue">v{v}</Tag> },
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
      width: 220,
      render: (_, record) => {
        const editable = isAdmin || record.ownerType === 'user';
        return (
          <Space>
            {editable && (
              <Button
                size="small"
                type="link"
                onClick={() => {
                  setEditing(record);
                  form.setFieldsValue({
                    ownerUserId: record.ownerUserId,
                    name: record.name,
                    description: record.description,
                    version: record.version,
                    fileUrl: record.fileUrl,
                    sceneType: 'sceneType' in record ? record.sceneType : undefined,
                  });
                  setModalOpen(true);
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
              <Popconfirm title={`确认删除该${label}？`} onConfirm={() => deleteMutation.mutate(record.id)}>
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
          {label}管理
        </Typography.Title>
        {canAddInCurrentTab && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditing(null);
              form.resetFields();
              form.setFieldsValue({ version: '1.0.0', sceneType: 'model' });
              setModalOpen(true);
            }}
          >
            添加{label}
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? `系统${label}` : `公共${label}` },
          { key: 'user', label: isAdmin ? `用户${label}` : `我的${label}` },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={`按${label}名称查询`}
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
        title={editing ? `编辑${label}` : `添加${label}`}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
      >
        <Form<AssetFormValues> form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true }]}>
              <Select options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))} />
            </Form.Item>
          )}
          <Form.Item name="name" label={`${label}名称`} rules={[{ required: true, message: `请输入${label}名称` }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          {!isAvatar && (
            <Form.Item name="sceneType" label="背景类型">
              <Select
                options={[
                  { value: 'model', label: '3D 场景模型' },
                  { value: 'image', label: '背景图' },
                ]}
              />
            </Form.Item>
          )}
          <Form.Item name="version" label="版本号（用于热更新）" rules={[{ required: true }]}>
            <Input placeholder="例如：1.0.0" />
          </Form.Item>
          <Form.Item label={`${label}文件（支持 ${maxHint}）`}>
            <Upload.Dragger
              accept=".zip"
              maxCount={1}
              beforeUpload={(file) => {
                form.setFieldValue('fileUrl', `/uploads/${kind}/${file.name}`);
                return false;
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽上传 {maxHint}</p>
            </Upload.Dragger>
          </Form.Item>
          <Form.Item name="fileUrl" hidden>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
