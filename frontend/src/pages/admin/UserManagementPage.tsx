import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import {
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { authApi } from '@/api/auth';
import { MODULE_PERMISSION_OPTIONS, type ModulePermissionKey, type UserAccount } from '@/types/auth';

interface UserFormValues {
  username: string;
  account: string;
  password?: string;
  permissions: ModulePermissionKey[];
  weatherCityCode?: string;
  weatherApiKey?: string;
}

/**
 * 对应技术方案 5.2 用户管理（仅管理员可见）：
 * - 列表：用户名、账号、权限、状态（已启用/已禁用）、操作（编辑、禁用/启用、删除）
 * - 添加/编辑：权限勾选至二级模块、天气城市代码、天气API-KEY
 * - 查询与排序：用户名/账号查询，重置，表头升/降序
 */
export const UserManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const [msgApi, contextHolder] = message.useMessage();
  const [keyword, setKeyword] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [form] = Form.useForm<UserFormValues>();

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
  });

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.username.toLowerCase().includes(q) || u.account.toLowerCase().includes(q),
    );
  }, [users, keyword]);

  const saveMutation = useMutation({
    mutationFn: async (values: UserFormValues) => {
      if (editing) {
        return authApi.updateUser(editing.id, values);
      }
      return authApi.createUser({ ...values, password: values.password || '123456' });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      msgApi.success(editing ? '用户信息已更新' : '用户创建成功');
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'enabled' | 'disabled' }) =>
      authApi.toggleUserStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: authApi.deleteUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      msgApi.success('已删除用户');
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ permissions: ['digital_human', 'avatar', 'background', 'voice'] });
    setModalOpen(true);
  };

  const openEdit = (record: UserAccount) => {
    setEditing(record);
    form.setFieldsValue({
      username: record.username,
      account: record.account,
      permissions: record.permissions,
      weatherCityCode: record.weatherCityCode,
    });
    setModalOpen(true);
  };

  const columns: ColumnsType<UserAccount> = [
    {
      title: '用户名',
      dataIndex: 'username',
      sorter: (a, b) => a.username.localeCompare(b.username, 'zh-CN'),
    },
    {
      title: '账号',
      dataIndex: 'account',
      sorter: (a, b) => a.account.localeCompare(b.account),
    },
    {
      title: '角色',
      dataIndex: 'role',
      render: (role) => <Tag color={role === 'admin' ? 'red' : 'blue'}>{role === 'admin' ? '管理员' : '普通用户'}</Tag>,
    },
    {
      title: '模块权限（二级）',
      dataIndex: 'permissions',
      render: (perms: ModulePermissionKey[]) => (
        <Space wrap size={[4, 4]}>
          {perms.slice(0, 4).map((k) => {
            const label = MODULE_PERMISSION_OPTIONS.find((o) => o.key === k)?.label ?? k;
            return <Tag key={k}>{label}</Tag>;
          })}
          {perms.length > 4 && <Tag>+{perms.length - 4}</Tag>}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      render: (s) => <Tag color={s === 'enabled' ? 'success' : 'default'}>{s === 'enabled' ? '已启用' : '已禁用'}</Tag>,
    },
    {
      title: '操作',
      width: 220,
      render: (_, record) => (
        <Space>
          <Button size="small" type="link" onClick={() => openEdit(record)}>
            编辑
          </Button>
          {record.role !== 'admin' && (
            <>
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
              <Popconfirm title="确认删除该用户？" onConfirm={() => deleteMutation.mutate(record.id)}>
                <Button size="small" type="link" danger>
                  删除
                </Button>
              </Popconfirm>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {contextHolder}
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          用户管理（单点登录与二级权限控制）
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          添加用户
        </Button>
      </div>

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="按用户名或账号查询"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ width: 260 }}
        />
        <Button icon={<ReloadOutlined />} onClick={() => setKeyword('')}>
          重置
        </Button>
      </Space>

      <Table
        rowKey="id"
        loading={isLoading}
        columns={columns}
        dataSource={filtered}
        pagination={{ pageSize: 10 }}
      />

      <Modal
        open={modalOpen}
        title={editing ? '编辑用户' : '添加用户'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={620}
      >
        <Form<UserFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input placeholder="请输入用户名" />
          </Form.Item>
          <Form.Item name="account" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
            <Input placeholder="请输入登录账号" disabled={Boolean(editing)} />
          </Form.Item>
          <Form.Item
            name="password"
            label={editing ? '重置密码（留空则不修改）' : '登录密码'}
            rules={editing ? [] : [{ required: true, message: '请输入登录密码' }]}
          >
            <Input.Password placeholder="请输入密码" />
          </Form.Item>
          <Form.Item name="permissions" label="开放模块权限（勾选至二级模块）">
            <Checkbox.Group style={{ width: '100%' }}>
              <Space wrap size={[12, 8]}>
                {MODULE_PERMISSION_OPTIONS.map((opt) => (
                  <Checkbox key={opt.key} value={opt.key}>
                    {opt.label}
                  </Checkbox>
                ))}
              </Space>
            </Checkbox.Group>
          </Form.Item>
          <Space style={{ width: '100%' }} size="middle">
            <Form.Item name="weatherCityCode" label="天气城市代码" style={{ flex: 1 }}>
              <Input placeholder="如：101010100" />
            </Form.Item>
            <Form.Item name="weatherApiKey" label="天气 API-KEY（服务端加密存储）" style={{ flex: 1 }}>
              <Input.Password placeholder="仅提交给后端保存，不入前端构建" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </Space>
  );
};
