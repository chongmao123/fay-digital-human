import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { InboxOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import {
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  Upload,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { resourcesApi } from '@/api/resources';
import { authApi } from '@/api/auth';
import { useAuth } from '@/contexts/AuthContext';
import type { EnableStatus, ResourceItem, ResourceType, ScopeOwner } from '@/types/digitalHuman';
import { DigitalHumanStage3D } from '@/components/DigitalHumanStage3D';

interface ResourceManagementPageProps {
  resourceType: ResourceType;
}

interface ResourceFormValues {
  ownerUserId?: string;
  name: string;
  keywordsText: string;
  digitalHumanExplain: boolean;
  driveMode?: 'text' | 'audio';
  explainContent?: string;
  fileUrl: string;
  fileFormat: string;
  fileSizeMb: number;
}

const META_MAP: Record<ResourceType, { title: string; accept: string; limitTip: string; defaultFmt: string }> = {
  video: { title: '视频资源（二期）', accept: '.mp4', limitTip: '支持 MP4，不超过 500MB', defaultFmt: 'mp4' },
  doc: { title: '文档资源（二期）', accept: '.pdf', limitTip: '支持 PDF，不超过 200MB', defaultFmt: 'pdf' },
  model3d: {
    title: '3D模型资源（二期）',
    accept: '.fbx,.obj,.glb',
    limitTip: '支持 FBX / OBJ，不超过 500MB',
    defaultFmt: 'fbx',
  },
};

export const ResourceManagementPage: React.FC<ResourceManagementPageProps> = ({ resourceType }) => {
  const meta = META_MAP[resourceType];
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceItem | null>(null);
  const [previewItem, setPreviewItem] = useState<ResourceItem | null>(null);
  const [form] = Form.useForm<ResourceFormValues>();

  const { data: list = [], isLoading } = useQuery({
    queryKey: ['resources', resourceType],
    queryFn: () => resourcesApi.list(resourceType),
  });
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
    mutationFn: async (values: ResourceFormValues) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const payload: Omit<ResourceItem, 'id' | 'createdAt' | 'status'> = {
        resourceType,
        ownerType: isAdmin ? activeTab : 'user',
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        keywords: values.keywordsText
          ? values.keywordsText
              .split(/[,，]/)
              .map((k) => k.trim())
              .filter(Boolean)
          : [],
        digitalHumanExplain: values.digitalHumanExplain,
        driveMode: resourceType === 'video' ? values.driveMode : 'text',
        explainContent: values.explainContent,
        fileUrl: values.fileUrl || `/uploads/${resourceType}/${values.name}.${meta.defaultFmt}`,
        fileFormat: values.fileFormat || meta.defaultFmt,
        fileSizeMb: values.fileSizeMb || 12,
      };
      if (editing) return resourcesApi.update(editing.id, payload);
      return resourcesApi.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['resources', resourceType] });
      qc.invalidateQueries({ queryKey: ['resources'] });
      msgApi.success('资源保存成功');
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnableStatus }) => resourcesApi.toggleStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resources', resourceType] }),
  });

  const deleteMutation = useMutation({
    mutationFn: resourcesApi.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['resources', resourceType] });
      msgApi.success('已删除资源');
    },
  });

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<ResourceItem> = [
    { title: '名称', dataIndex: 'name' },
    {
      title: '关键词',
      dataIndex: 'keywords',
      render: (kws: string[]) => (
        <Space wrap size={[4, 4]}>
          {kws.map((k) => (
            <Tag key={k}>{k}</Tag>
          ))}
        </Space>
      ),
    },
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
      width: 240,
      render: (_, record) => {
        const editable = isAdmin || record.ownerType === 'user';
        return (
          <Space>
            <Button size="small" type="link" onClick={() => setPreviewItem(record)}>
              查看
            </Button>
            {editable && (
              <Button
                size="small"
                type="link"
                onClick={() => {
                  setEditing(record);
                  form.setFieldsValue({
                    ownerUserId: record.ownerUserId,
                    name: record.name,
                    keywordsText: record.keywords.join('，'),
                    digitalHumanExplain: record.digitalHumanExplain,
                    driveMode: record.driveMode,
                    explainContent: record.explainContent,
                    fileUrl: record.fileUrl,
                    fileFormat: record.fileFormat,
                    fileSizeMb: record.fileSizeMb,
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
              <Popconfirm title="确认删除该资源？" onConfirm={() => deleteMutation.mutate(record.id)}>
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
          {meta.title}
        </Typography.Title>
        {canAddInCurrentTab && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditing(null);
              form.resetFields();
              form.setFieldsValue({ digitalHumanExplain: true, driveMode: 'text', fileSizeMb: 10 });
              setModalOpen(true);
            }}
          >
            添加资源
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? '系统资源' : '公共资源' },
          { key: 'user', label: isAdmin ? '用户资源' : '我的资源' },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="按名称查询"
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
        title={editing ? '编辑资源' : '添加资源'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={640}
      >
        <Form<ResourceFormValues> form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true }]}>
              <Select options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))} />
            </Form.Item>
          )}
          <Form.Item label="上传资源文件">
            <Upload.Dragger
              accept={meta.accept}
              maxCount={1}
              beforeUpload={(file) => {
                const pureName = file.name.replace(/\.[^.]+$/, '').slice(0, 50);
                if (!form.getFieldValue('name')) form.setFieldValue('name', pureName);
                form.setFieldsValue({
                  fileUrl: `/uploads/${resourceType}/${file.name}`,
                  fileFormat: file.name.split('.').pop()?.toLowerCase() || meta.defaultFmt,
                  fileSizeMb: Number((file.size / (1024 * 1024)).toFixed(2)) || 1,
                });
                return false;
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">{meta.limitTip}</p>
            </Upload.Dragger>
          </Form.Item>
          <Form.Item name="name" label="资源名称（不超过50字）" rules={[{ required: true, max: 50 }]}>
            <Input maxLength={50} showCount />
          </Form.Item>
          <Form.Item name="keywordsText" label="匹配关键词（逗号分隔，用于对话关联推送）">
            <Input placeholder="例如：展厅，企业介绍，宣传片" />
          </Form.Item>
          <Form.Item name="digitalHumanExplain" label="数字人讲解开关" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.digitalHumanExplain !== cur.digitalHumanExplain}>
            {({ getFieldValue }) =>
              getFieldValue('digitalHumanExplain') ? (
                <>
                  {resourceType === 'video' && (
                    <Form.Item name="driveMode" label="驱动方式">
                      <Radio.Group>
                        <Radio value="text">文字驱动</Radio>
                        <Radio value="audio">音频驱动（自动提取视频音频+时间轴TTS）</Radio>
                      </Radio.Group>
                    </Form.Item>
                  )}
                  <Form.Item noStyle shouldUpdate>
                    {({ getFieldValue: gf }) =>
                      resourceType !== 'video' || gf('driveMode') !== 'audio' ? (
                        <Form.Item name="explainContent" label="讲解内容（不超过5000字）">
                          <Input.TextArea rows={3} maxLength={5000} showCount />
                        </Form.Item>
                      ) : null
                    }
                  </Form.Item>
                </>
              ) : null
            }
          </Form.Item>
          <Form.Item name="fileUrl" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="fileFormat" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="fileSizeMb" hidden>
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(previewItem)}
        title={previewItem?.name}
        onCancel={() => setPreviewItem(null)}
        footer={null}
        width={720}
      >
        {previewItem?.resourceType === 'video' && (
          <video src={previewItem.fileUrl} controls style={{ width: '100%', maxHeight: 400 }} />
        )}
        {previewItem?.resourceType === 'doc' && (
          <Typography.Paragraph>
            文档预览路径：{previewItem.fileUrl}（{previewItem.fileSizeMb} MB）
          </Typography.Paragraph>
        )}
        {previewItem?.resourceType === 'model3d' && (
          <div style={{ height: 340 }}>
            <DigitalHumanStage3D animationState="idle" sceneName="展厅" interactiveOrbit />
          </div>
        )}
      </Modal>
    </Space>
  );
};
