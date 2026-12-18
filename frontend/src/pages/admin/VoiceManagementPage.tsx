import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AudioOutlined,
  InboxOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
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
import { VOICE_AUDITION_SAMPLE_TEXT, VOICE_RECORD_SAMPLE_TEXTS } from '@/api/mockData';
import { useAuth } from '@/contexts/AuthContext';
import type { EnableStatus, ScopeOwner, VoiceAsset } from '@/types/digitalHuman';

interface VoiceFormValues {
  ownerUserId?: string;
  name: string;
  description?: string;
  gender?: 'male' | 'female';
  sourceType: 'upload' | 'record';
  audioText?: string;
  sampleText: string;
}

/**
 * 对应技术方案 5.6 & 6.5 声音管理（含声音克隆上传、3~60秒实时录音、试听文本生成）
 */
export const VoiceManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [activeTab, setActiveTab] = useState<ScopeOwner>('system');
  const [keyword, setKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VoiceAsset | null>(null);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecRef = useRef(0);
  const [form] = Form.useForm<VoiceFormValues>();

  const { data: voices = [], isLoading } = useQuery({
    queryKey: ['voices'],
    queryFn: assetsApi.listVoices,
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: authApi.listUsers,
    enabled: isAdmin,
  });

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, []);

  const stopRecording = () => {
    // 5.6(2)：若不足3秒就点击结束，提示并继续录制
    if (recordSecRef.current < 3) {
      msgApi.warning('录音时长至少需要3秒，请继续录制');
      return;
    }
    mediaRecorderRef.current?.stop();
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      msgApi.warning('当前浏览器不支持麦克风录制，已启用模拟录音');
      setRecording(true);
      recordSecRef.current = 0;
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        recordSecRef.current += 1;
        setRecordSec(recordSecRef.current);
        if (recordSecRef.current >= 60) stopRecording();
      }, 1000);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setRecordedBlobUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      recordSecRef.current = 0;
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        recordSecRef.current += 1;
        setRecordSec(recordSecRef.current);
        if (recordSecRef.current >= 60) {
          stopRecording();
        }
      }, 1000);
    } catch {
      msgApi.error('无法访问麦克风，请检查浏览器权限');
    }
  };

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const uq = ownerFilter.trim().toLowerCase();
    return voices.filter((v) => {
      if (v.ownerType !== activeTab) return false;
      if (!isAdmin && v.status === 'disabled') return false;
      if (q && !v.name.toLowerCase().includes(q)) return false;
      if (isAdmin && uq && !v.ownerUsername.toLowerCase().includes(uq)) return false;
      return true;
    });
  }, [voices, activeTab, isAdmin, keyword, ownerFilter]);

  const saveMutation = useMutation({
    mutationFn: async (values: VoiceFormValues) => {
      const targetUser = users.find((u) => u.id === values.ownerUserId);
      const payload: Omit<VoiceAsset, 'id' | 'createdAt' | 'status'> = {
        ownerType: isAdmin ? activeTab : 'user',
        ownerUserId: isAdmin && activeTab === 'user' ? values.ownerUserId : user?.id,
        ownerUsername:
          isAdmin && activeTab === 'user'
            ? targetUser?.username || '用户'
            : user?.username || '系统管理员',
        previewUrl: '',
        name: values.name,
        description: values.description,
        gender: isAdmin && activeTab === 'system' ? values.gender : undefined,
        sourceType: values.sourceType,
        audioText: values.sourceType === 'upload' ? values.audioText : undefined,
        sampleText: values.sampleText,
        previewAudioUrl: recordedBlobUrl ?? undefined,
      };
      if (editing) return assetsApi.updateVoice(editing.id, payload);
      return assetsApi.createVoice(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['voices'] });
      msgApi.success(editing ? '声音更新成功' : '已提交声音克隆并生成音色');
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnableStatus }) => assetsApi.toggleVoiceStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['voices'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: assetsApi.deleteVoice,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['voices'] });
      msgApi.success('已删除声音');
    },
  });

  const playVoiceSample = (record: VoiceAsset) => {
    if (record.previewAudioUrl) {
      const audio = new Audio(record.previewAudioUrl);
      void audio.play();
      return;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(record.sampleText || VOICE_AUDITION_SAMPLE_TEXT);
      utter.lang = 'zh-CN';
      utter.pitch = record.gender === 'male' ? 0.85 : 1.1;
      window.speechSynthesis.speak(utter);
      msgApi.info(`正在试听：${record.name}`);
    }
  };

  const canAddInCurrentTab = isAdmin || activeTab === 'user';

  const columns: ColumnsType<VoiceAsset> = [
    {
      title: '声音名称',
      dataIndex: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
    },
    { title: '描述', dataIndex: 'description', ellipsis: true },
    {
      title: '性别',
      dataIndex: 'gender',
      render: (g) => (g ? (g === 'male' ? '男' : '女') : '—'),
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
            <Button size="small" type="link" icon={<PlayCircleOutlined />} onClick={() => playVoiceSample(record)}>
              播放
            </Button>
            {editable && (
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
              <Popconfirm title="确认删除该声音？" onConfirm={() => deleteMutation.mutate(record.id)}>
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
          声音管理（声音克隆）
        </Typography.Title>
        {canAddInCurrentTab && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditing(null);
              setRecordedBlobUrl(null);
              form.resetFields();
              form.setFieldsValue({
                sourceType: 'upload',
                gender: 'female',
                sampleText: VOICE_AUDITION_SAMPLE_TEXT,
              });
              setModalOpen(true);
            }}
          >
            添加声音
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as ScopeOwner)}
        items={[
          { key: 'system', label: isAdmin ? '系统声音' : '公共声音' },
          { key: 'user', label: isAdmin ? '用户声音' : '我的声音' },
        ]}
      />

      <Space wrap>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="按声音名称查询"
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
        title={editing ? '编辑声音' : '添加声音（声音克隆）'}
        onCancel={() => setModalOpen(false)}
        okText={editing ? '保存' : '开始生成'}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={680}
      >
        <Form<VoiceFormValues> form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          {isAdmin && activeTab === 'user' && (
            <Form.Item name="ownerUserId" label="所属用户" rules={[{ required: true }]}>
              <Select options={users.map((u) => ({ value: u.id, label: `${u.username} (${u.account})` }))} />
            </Form.Item>
          )}
          <Form.Item name="name" label="声音名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input />
          </Form.Item>
          {isAdmin && activeTab === 'system' && (
            <Form.Item name="gender" label="性别" rules={[{ required: true }]}>
              <Radio.Group>
                <Radio value="female">女</Radio>
                <Radio value="male">男</Radio>
              </Radio.Group>
            </Form.Item>
          )}

          <Form.Item name="sourceType" label="声音文件来源">
            <Radio.Group>
              <Radio.Button value="upload">上传音频（MP3/WAV）</Radio.Button>
              <Radio.Button value="record">在线录制音频（3~60秒）</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.sourceType !== cur.sourceType}>
            {({ getFieldValue }) =>
              getFieldValue('sourceType') === 'upload' ? (
                <>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="上传指南：无背景噪音清晰语音，时长 3-60 秒（推荐 3-10 秒），支持 MP3/WAV，最大不超过 30MB。"
                  />
                  <Form.Item label="上传音频文件">
                    <Upload.Dragger
                      accept=".mp3,.wav"
                      maxCount={1}
                      beforeUpload={(file) => {
                        form.setFieldValue('audioText', `【系统自动识别文本校验】已解析音频 ${file.name} 内容，请核对无误后生成。`);
                        return false;
                      }}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined />
                      </p>
                      <p className="ant-upload-text">点击或拖拽 MP3 / WAV 文件上传</p>
                    </Upload.Dragger>
                  </Form.Item>
                  <Form.Item name="audioText" label="音频文本（请校验与语音内容是否相符）">
                    <Input.TextArea rows={2} placeholder="上传后自动解析，支持手动修正" />
                  </Form.Item>
                </>
              ) : (
                <div style={{ marginBottom: 16 }}>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 10 }}
                    message={
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>请保持环境安静，照着以下示例文本清晰朗读（3-60秒）：</span>
                        <Button
                          size="small"
                          type="link"
                          onClick={() => setSampleIdx((i) => (i + 1) % VOICE_RECORD_SAMPLE_TEXTS.length)}
                        >
                          换一段文本
                        </Button>
                      </div>
                    }
                    description={VOICE_RECORD_SAMPLE_TEXTS[sampleIdx]}
                  />
                  <Space>
                    {!recording ? (
                      <Button type="primary" icon={<AudioOutlined />} onClick={startRecording}>
                        开始录音
                      </Button>
                    ) : (
                      <Button danger icon={<StopOutlined />} onClick={stopRecording}>
                        结束录音（已录 {recordSec}s / 最少 3s）
                      </Button>
                    )}
                    {recordedBlobUrl && <Tag color="success">已录制音频样本</Tag>}
                  </Space>
                </div>
              )
            }
          </Form.Item>

          <Form.Item name="sampleText" label="试听文本（用于生成克隆音色试听）" rules={[{ required: true }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
