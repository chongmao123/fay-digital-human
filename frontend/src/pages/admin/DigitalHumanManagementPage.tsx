import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileTextOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Slider,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { canManageHuman, digitalHumanApi } from '@/api/digitalHuman';
import { assetsApi } from '@/api/assets';
import { knowledgeApi } from '@/api/knowledge';
import { authApi } from '@/api/auth';
import { useAuth } from '@/contexts/AuthContext';
import type { DigitalHumanConfig, ScopeOwner } from '@/types/digitalHuman';

interface DhFormValues {
  ownerUserId?: string;
  name: string;
  description?: string;
  persona: string;
  avatarId: string;
  backgroundId: string;
  voiceId: string;
  speechRate: number;
  pitch: number;
  knowledgeBaseIds: string[];
  wakeWordText: string;
  wakeSensitivity: number;
  interruptWordText: string;
  interruptSensitivity: number;
  greetingText: string;
  waitingText: string;
  lectureEnabled: boolean;
  lectureContent: string;
  lectureTriggerText: string;
  lectureCloseText: string;
}

/**
 * 对应技术方案 5.3 & 6.2 数字人管理：
 * - 管理员端：系统数字人 / 用户数字人
 * - 普通用户端：公共数字人（只读） / 我的数字人（可增删改）
 */
export const DigitalHumanManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DigitalHumanConfig | null>(null);
  const [form] = Form.useForm<DhFormValues>();

  const { data: list = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['digitalHumans'],
    queryFn: digitalHumanApi.list,
  });
  const { data: avatars = [] } = useQuery({ queryKey: ['avatars'], queryFn: assetsApi.listAvatars });
  const { data: backgrounds = [] } = useQuery({
    queryKey: ['backgrounds'],
    queryFn: assetsApi.listBackgrounds,
  });
  const { data: voices = [] } = useQuery({ queryKey: ['voices'], queryFn: assetsApi.listVoices });
  const { data: docKbs = [] } = useQuery({ queryKey: ['kbs', 'doc'], queryFn: () => knowledgeApi.list('doc') });
  const { data: qaKbs = [] } = useQuery({ queryKey: ['kbs', 'qa'], queryFn: () => knowledgeApi.list('qa') });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
    enabled: isAdmin,
  });

  const allEnabledKbs = useMemo(
    () => [...docKbs, ...qaKbs].filter((k) => k.status === 'enabled'),
    [docKbs, qaKbs],
  );

  // 5.3 注意：系统数字人仅显示系统预设内容；用户数字人显示系统预设+用户内容
  const scopedAvatars = useMemo(
    () =>
      avatars.filter(
        (a) => a.status === 'enabled' && (activeTab === 'system' ? a.ownerType === 'system' : true),
      ),
    [avatars, activeTab],
  );
  const scopedBackgrounds = useMemo(
    () =>
      backgrounds.filter(
        (b) => b.status === 'enabled' && (activeTab === 'system' ? b.ownerType === 'system' : true),
      ),
    [backgrounds, activeTab],
  );
  const scopedVoices = useMemo(
    () =>
      voices.filter(
        (v) => v.status === 'enabled' && (activeTab === 'system' ? v.ownerType === 'system' : true),
      ),
    [voices, activeTab],
  );

  const filteredList = useMemo(() => {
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
    mutationFn: async (values: DhFormValues) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const payload: Omit<DigitalHumanConfig, 'id' | 'createdAt' | 'status'> = {
        ownerType: isAdmin ? activeTab : 'user',
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        description: values.description,
        persona: values.persona,
        avatarId: values.avatarId,
        backgroundId: values.backgroundId,
        voiceId: values.voiceId,
        speechRate: values.speechRate,
        pitch: values.pitch,
        knowledgeBaseIds: values.knowledgeBaseIds || [],
        wakeWords: values.wakeWordText
          ? values.wakeWordText
              .split(/[,，]/)
              .map((w) => ({ word: w.trim(), sensitivity: values.wakeSensitivity }))
              .filter((w) => w.word)
          : [],
        interruptWords: values.interruptWordText
          ? values.interruptWordText
              .split(/[,，]/)
              .map((w) => w.trim(),
              )
              .filter(Boolean)
              .map((w) => ({ word: w, sensitivity: values.interruptSensitivity }))
          : [],
        greetings: values.greetingText
          ? values.greetingText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        waitingPhrases: values.waitingText
          ? values.waitingText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        lectureMode: {
          enabled: values.lectureEnabled,
          content: values.lectureContent || '',
          triggerWords: [{ word: values.lectureTriggerText || '开始讲解', sensitivity: 80 }],
          closeWords: [{ word: values.lectureCloseText || '结束讲解', sensitivity: 85 }],
        },
      };

      if (editing) {
        if (!canManageHuman(user, editing)) throw new Error('无权修改该数字人');
        return digitalHumanApi.update(editing.id, payload);
      }
      return digitalHumanApi.create(payload);
    },
    onError: (err) => msgApi.error(err.message),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['digitalHumans'] });
      msgApi.success(editing ? '数字人更新成功' : '数字人创建成功');
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'enabled' | 'disabled' }) =>
      digitalHumanApi.toggleStatus(id, status),
    onError: (err) => msgApi.error(err.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['digitalHumans'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (record: DigitalHumanConfig) => {
      if (!canManageHuman(user, record)) throw new Error('无权删除该数字人');
      await digitalHumanApi.remove(record.id);
    },
    onError: (err) => msgApi.error(err.message),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['digitalHumans'] });
      msgApi.success('已删除数字人');
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      speechRate: 1.0,
      pitch: 1.0,
      wakeWordText: '你好小珀',
      wakeSensitivity: 80,
      interruptWordText: '停止回复',
      interruptSensitivity: 85,
      greetingText: '您好，请问有什么可以帮到您。',
      waitingText: '请稍等，我想一下…',
      lectureEnabled: false,
      lectureTriggerText: '开始讲解',
      lectureCloseText: '结束讲解',
      knowledgeBaseIds: [],
    });
    setModalOpen(true);
  };

  const openEdit = (record: DigitalHumanConfig) => {
    setEditing(record);
    form.setFieldsValue({
      ownerUserId: record.ownerUserId,
      name: record.name,
      description: record.description,
      persona: record.persona,
      avatarId: record.avatarId,
      backgroundId: record.backgroundId,
      voiceId: record.voiceId,
      speechRate: record.speechRate,
      pitch: record.pitch,
      knowledgeBaseIds: record.knowledgeBaseIds,
      wakeWordText: record.wakeWords.map((w) => w.word).join('，'),
      wakeSensitivity: record.wakeWords[0]?.sensitivity ?? 80,
      interruptWordText: record.interruptWords.map((w) => w.word).join('，'),
      interruptSensitivity: record.interruptWords[0]?.sensitivity ?? 85,
      greetingText: record.greetings.join('\n'),
      waitingText: record.waitingPhrases.join('\n'),
      lectureEnabled: record.lectureMode.enabled,
      lectureContent: record.lectureMode.content,
      lectureTriggerText: record.lectureMode.triggerWords[0]?.word ?? '开始讲解',
      lectureCloseText: record.lectureMode.closeWords[0]?.word ?? '结束讲解',
    });
    setModalOpen(true);
  };

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<DigitalHumanConfig> = [
    {
      title: '数字人名称',
      dataIndex: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
    },
    { title: '描述', dataIndex: 'description', ellipsis: true },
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
        if (!canManageHuman(user, record)) return <Typography.Text type="secondary">只读</Typography.Text>;
        return (
          <Space>
            <Button size="small" type="link" onClick={() => openEdit(record)}>
              编辑
            </Button>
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
            <Popconfirm
              title={record.ownerType === 'system' ? '删除后所有用户都将无法使用该公共数字人，确认删除？' : '确认删除该数字人？'}
              onConfirm={() => deleteMutation.mutate(record)}
            >
              <Button size="small" type="link" danger>
                删除
              </Button>
            </Popconfirm>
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
          数字人管理
        </Typography.Title>
        <Space wrap>
          <Button icon={<FileTextOutlined />} onClick={() => navigate('/admin/digital-humans/new')}>
            长表单配置
          </Button>
          {canAddInCurrentTab && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              快速添加
            </Button>
          )}
        </Space>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? '系统数字人' : '公共数字人' },
          { key: 'user', label: isAdmin ? '用户数字人' : '我的数字人' },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="按数字人名称查询"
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

      {isError && (
        <Alert type="warning" showIcon title="数字人列表加载失败"
          action={<Button size="small" onClick={() => refetch()}>重新加载</Button>} />
      )}
      <Table rowKey="id" loading={isLoading} columns={columns} dataSource={filteredList} />

      <Modal
        open={modalOpen}
        title={editing ? '编辑数字人配置' : '添加数字人'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={760}
      >
        <Form<DhFormValues> form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true, message: '请选择用户' }]}>
              <Select
                options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))}
              />
            </Form.Item>
          )}
          <Space style={{ width: '100%' }} size="middle">
            <Form.Item
              name="name"
              label="名称（不超过10字）"
              rules={[{ required: true, max: 10, message: '请输入不超过10字的名称' }]}
              style={{ flex: 1 }}
            >
              <Input maxLength={10} showCount />
            </Form.Item>
            <Form.Item
              name="description"
              label="描述（不超过50字，非必填）"
              rules={[{ max: 50 }]}
              style={{ flex: 2 }}
            >
              <Input maxLength={50} showCount />
            </Form.Item>
          </Space>

          <Form.Item
            name="persona"
            label="身份设定（不超过2000字）"
            rules={[{ required: true, max: 2000, message: '请输入身份设定' }]}
          >
            <Input.TextArea rows={3} maxLength={2000} showCount />
          </Form.Item>

          <Space style={{ width: '100%' }} size="middle">
            <Form.Item name="avatarId" label="形象" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select options={scopedAvatars.map((a) => ({ value: a.id, label: a.name }))} />
            </Form.Item>
            <Form.Item name="backgroundId" label="背景" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select options={scopedBackgrounds.map((b) => ({ value: b.id, label: b.name }))} />
            </Form.Item>
            <Form.Item name="voiceId" label="声音" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select
                options={scopedVoices.map((v) => ({
                  value: v.id,
                  label: v.gender ? `${v.name} (${v.gender === 'male' ? '男声' : '女声'})` : v.name,
                }))}
              />
            </Form.Item>
          </Space>

          <Space style={{ width: '100%', alignItems: 'center' }} size="large">
            <Form.Item name="speechRate" label="语速 (0.5 - 2.0)" style={{ width: 240 }}>
              <Slider min={0.5} max={2.0} step={0.1} />
            </Form.Item>
            <Form.Item name="pitch" label="音高 (0.5 - 2.0)" style={{ width: 240 }}>
              <Slider min={0.5} max={2.0} step={0.1} />
            </Form.Item>
            <Button
              size="small"
              onClick={() => form.setFieldsValue({ speechRate: 1.0, pitch: 1.0 })}
            >
              重置语速音高
            </Button>
          </Space>

          <Form.Item name="knowledgeBaseIds" label="接入知识库（可多选，已禁用知识库自动过滤）">
            <Select
              mode="multiple"
              options={allEnabledKbs.map((k) => ({
                value: k.id,
                label: `[${k.kbType === 'doc' ? '文档' : '问答'}] ${k.name}`,
              }))}
            />
          </Form.Item>

          <Space style={{ width: '100%' }} size="middle">
            <Form.Item name="wakeWordText" label="唤醒词（逗号分隔，每词<=10字）" style={{ flex: 2 }}>
              <Input />
            </Form.Item>
            <Form.Item name="wakeSensitivity" label="唤醒灵敏度" style={{ width: 130 }}>
              <InputNumber min={1} max={100} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="interruptWordText" label="打断词（逗号分隔）" style={{ flex: 2 }}>
              <Input />
            </Form.Item>
            <Form.Item name="interruptSensitivity" label="打断灵敏度" style={{ width: 130 }}>
              <InputNumber min={1} max={100} style={{ width: '100%' }} />
            </Form.Item>
          </Space>

          <Space style={{ width: '100%' }} size="middle">
            <Form.Item name="greetingText" label="开场白（每行一条，<=200字）" style={{ flex: 1 }}>
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="waitingText" label="等待词（每行一条，<=20字）" style={{ flex: 1 }}>
              <Input.TextArea rows={2} />
            </Form.Item>
          </Space>

          <Form.Item name="lectureEnabled" label="开启讲解模式" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.lectureEnabled !== cur.lectureEnabled}>
            {({ getFieldValue }) =>
              getFieldValue('lectureEnabled') ? (
                <>
                  <Form.Item name="lectureContent" label="讲解内容（不超过5000字）">
                    <Input.TextArea rows={3} maxLength={5000} showCount />
                  </Form.Item>
                  <Space style={{ width: '100%' }} size="middle">
                    <Form.Item name="lectureTriggerText" label="讲解触发词" style={{ flex: 1 }}>
                      <Input maxLength={10} />
                    </Form.Item>
                    <Form.Item name="lectureCloseText" label="讲解关闭词" style={{ flex: 1 }}>
                      <Input maxLength={10} />
                    </Form.Item>
                  </Space>
                </>
              ) : null
            }
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
