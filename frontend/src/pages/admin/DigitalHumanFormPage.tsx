import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AudioOutlined, BookOutlined, CommentOutlined, PlusOutlined, SaveOutlined, SkinOutlined, UserOutlined } from '@ant-design/icons';
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Input,
  InputNumber,
  Result,
  Spin,
  Select,
  Slider,
  Space,
  Switch,
  Typography,
  message,
} from 'antd';
import { assetsApi } from '@/api/assets';
import { canManageHuman, digitalHumanApi } from '@/api/digitalHuman';
import { useAuth } from '@/contexts/AuthContext';
import { knowledgeApi } from '@/api/knowledge';
import type { DigitalHumanConfig, TriggerWordItem } from '@/types/digitalHuman';

const GROUPS = [
  { id: 'basic', label: '基本信息', icon: <UserOutlined /> },
  { id: 'appearance', label: '形象与背景', icon: <SkinOutlined /> },
  { id: 'voice', label: '声音设置', icon: <AudioOutlined /> },
  { id: 'knowledge', label: '关联知识库', icon: <BookOutlined /> },
  { id: 'dialogue', label: '话术与讲解', icon: <CommentOutlined /> },
];

const emptyWord = (): TriggerWordItem => ({ word: '', sensitivity: 0.6 });

export const DigitalHumanFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const humans = useQuery({ queryKey: ['digitalHumans'], queryFn: digitalHumanApi.list, enabled: !!id });
  if (id && humans.isPending) return <Spin />;
  if (id && humans.isError) {
    return <Result status="error" title="数字人加载失败" extra={<Button onClick={() => humans.refetch()}>重新加载</Button>} />;
  }
  const existing = humans.data?.find((item) => item.id === id);
  if (id && (!existing || !canManageHuman(user, existing))) {
    return <Result status="403" title="数字人不存在或无权编辑" extra={<Link to="/admin/digital-humans">返回列表</Link>} />;
  }
  return <HumanEditor key={id ?? 'new'} existing={existing} />;
};

function HumanEditor({ existing }: { existing?: DigitalHumanConfig }) {
  const { user, isAdmin } = useAuth();
  const id = existing?.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [msgApi, contextHolder] = message.useMessage();
  const { data: avatars = [] } = useQuery({ queryKey: ['avatars'], queryFn: assetsApi.listAvatars });
  const { data: backgrounds = [] } = useQuery({ queryKey: ['backgrounds'], queryFn: assetsApi.listBackgrounds });
  const { data: voices = [] } = useQuery({ queryKey: ['voices'], queryFn: assetsApi.listVoices });
  const { data: docKbs = [] } = useQuery({ queryKey: ['kbs', 'doc'], queryFn: () => knowledgeApi.list('doc') });
  const { data: qaKbs = [] } = useQuery({ queryKey: ['kbs', 'qa'], queryFn: () => knowledgeApi.list('qa') });

  const [form, setForm] = useState<DigitalHumanConfig>(() => ({
    id: '',
    ownerType: existing?.ownerType ?? (isAdmin ? 'system' : 'user'),
    ownerUserId: existing ? existing.ownerUserId : user?.id,
    ownerUsername: existing?.ownerUsername ?? user?.username ?? '',
    previewUrl: existing?.previewUrl ?? '',
    name: existing?.name ?? '',
    description: existing?.description ?? '',
    persona: existing?.persona ?? '',
    avatarId: existing?.avatarId ?? avatars[0]?.id ?? '',
    backgroundId: existing?.backgroundId ?? backgrounds[0]?.id ?? '',
    voiceId: existing?.voiceId ?? voices[0]?.id ?? '',
    speechRate: existing?.speechRate ?? 1,
    pitch: existing?.pitch ?? 1,
    knowledgeBaseIds: existing?.knowledgeBaseIds ?? [],
    wakeWords: existing?.wakeWords ?? [emptyWord()],
    interruptWords: existing?.interruptWords ?? [emptyWord()],
    greetings: existing?.greetings ?? [''],
    waitingPhrases: existing?.waitingPhrases ?? [''],
    lectureMode: existing?.lectureMode ?? {
      enabled: false,
      content: '',
      triggerWords: [emptyWord()],
      closeWords: [emptyWord()],
    },
    status: 'enabled',
    createdAt: '',
  }));

  const set = <K extends keyof DigitalHumanConfig>(key: K, value: DigitalHumanConfig[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    if (!form.name.trim()) {
      msgApi.error('请输入数字人名称');
      return;
    }
    const payload: Omit<DigitalHumanConfig, 'id' | 'createdAt' | 'status'> = {
      ownerType: isAdmin ? form.ownerType : 'user',
      ownerUserId: isAdmin ? form.ownerUserId : user?.id,
      ownerUsername: isAdmin ? form.ownerUsername : user?.username ?? '',
      previewUrl: form.previewUrl,
      name: form.name,
      description: form.description,
      persona: form.persona,
      avatarId: form.avatarId,
      backgroundId: form.backgroundId,
      voiceId: form.voiceId,
      speechRate: form.speechRate,
      pitch: form.pitch,
      knowledgeBaseIds: form.knowledgeBaseIds,
      wakeWords: form.wakeWords.filter((w) => w.word.trim()),
      interruptWords: form.interruptWords.filter((w) => w.word.trim()),
      greetings: form.greetings.filter((w) => w.trim()),
      waitingPhrases: form.waitingPhrases.filter((w) => w.trim()),
      lectureMode: form.lectureMode,
    };
    try {
      if (id) {
        await digitalHumanApi.update(id, payload);
        msgApi.success('数字人已更新');
      } else {
        await digitalHumanApi.create(payload);
        msgApi.success('数字人已创建');
      }
      void qc.invalidateQueries({ queryKey: ['digitalHumans'] });
      navigate('/admin/digital-humans');
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : '保存失败');
    }
  };

  const wordEditor = (label: string, words: TriggerWordItem[], onChange: (next: TriggerWordItem[]) => void) => (
    <div className="admin-repeat-fields">
      {words.map((word, index) => (
        <Space key={`${label}-${index}`} wrap>
          <Input
            style={{ width: 220 }}
            value={word.word}
            placeholder={`${label}，≤10 字`}
            maxLength={10}
            onChange={(e) => {
              const next = [...words];
              next[index] = { ...next[index], word: e.target.value };
              onChange(next);
            }}
          />
          <span>灵敏度</span>
          <Slider
            style={{ width: 140 }}
            min={0}
            max={1}
            step={0.05}
            value={word.sensitivity}
            onChange={(value) => {
              const next = [...words];
              next[index] = { ...next[index], sensitivity: value };
              onChange(next);
            }}
          />
          <span className="hp-mono">{word.sensitivity.toFixed(2)}</span>
          <Button size="small" danger onClick={() => onChange(words.filter((_, i) => i !== index))}>删除</Button>
        </Space>
      ))}
      <Button size="small" icon={<PlusOutlined />} onClick={() => onChange([...words, emptyWord()])}>添加{label}</Button>
    </div>
  );

  const lineEditor = (label: string, lines: string[], onChange: (next: string[]) => void, maxLength: number) => (
    <div className="admin-repeat-fields">
      {lines.map((line, index) => (
        <Space key={`${label}-${index}`} className="admin-line-editor">
          <Input.TextArea
            rows={2}
            value={line}
            maxLength={maxLength}
            placeholder={label}
            onChange={(e) => {
              const next = [...lines];
              next[index] = e.target.value;
              onChange(next);
            }}
          />
          <Button size="small" danger onClick={() => onChange(lines.filter((_, i) => i !== index))}>删除</Button>
        </Space>
      ))}
      <Button size="small" icon={<PlusOutlined />} onClick={() => onChange([...lines, ''])}>添加{label.split('，')[0]}</Button>
    </div>
  );

  return (
    <div className="admin-human-form">
      {contextHolder}
      <div className="hp-client-wrap">
        <div className="admin-form-head">
          <h1>{id ? '编辑数字人' : '添加数字人'}</h1>
          <Space wrap>
            <Link to="/admin/digital-humans"><Button>取消</Button></Link>
            <Button type="primary" icon={<SaveOutlined />} onClick={save}>保存数字人</Button>
          </Space>
        </div>

        <div className="admin-form-layout">
          <nav className="admin-form-nav" aria-label="数字人配置分组">
            {GROUPS.map((group) => (
              <a key={group.id} href={`#${group.id}`}>
                {group.icon}{group.label}
              </a>
            ))}
          </nav>

          <div className="admin-form-sections">
            <Card id="basic" title="基本信息">
              <div className="hp-form-grid">
                <label htmlFor="human-preview">预览图 URL</label>
                <Input id="human-preview" value={form.previewUrl} onChange={(e) => set('previewUrl', e.target.value)} placeholder="输入 JPG、JPEG 或 PNG 图片地址，图片不超过 2 MB" />
                <label htmlFor="human-name">名称 <span className="admin-required">*</span></label>
                <Input id="human-name" aria-required value={form.name} maxLength={10} onChange={(e) => set('name', e.target.value)} placeholder="为数字人命名，最多 10 字" />
                <label htmlFor="human-description">描述</label>
                <Input id="human-description" value={form.description ?? ''} maxLength={50} onChange={(e) => set('description', e.target.value)} placeholder="简短介绍数字人的用途，最多 50 字（选填）" />
                <label htmlFor="human-persona">角色设定</label>
                <Input.TextArea id="human-persona" rows={5} value={form.persona} maxLength={2000} onChange={(e) => set('persona', e.target.value)} placeholder="描述数字人的身份、专业领域和表达风格，最多 2000 字" />
                <label htmlFor="human-owner">归属</label>
                <Select
                  id="human-owner"
                  disabled={!isAdmin}
                  value={form.ownerType}
                  onChange={(value) => set('ownerType', value)}
                  options={[{ value: 'system', label: '系统数字人' }, { value: 'user', label: '用户数字人' }]}
                />
              </div>
            </Card>

            <Card id="appearance" title="形象与背景">
              <div className="hp-form-grid">
                <label htmlFor="human-avatar">形象</label>
                <Select id="human-avatar" value={form.avatarId} onChange={(value) => set('avatarId', value)} options={avatars.map((a) => ({ value: a.id, label: a.name }))} />
                <label htmlFor="human-background">背景</label>
                <Select id="human-background" value={form.backgroundId} onChange={(value) => set('backgroundId', value)} options={backgrounds.map((b) => ({ value: b.id, label: b.name }))} />
              </div>
            </Card>

            <Card id="voice" title="声音设置">
              <div className="hp-form-grid">
                <label htmlFor="human-voice">音色</label>
                <Select id="human-voice" value={form.voiceId} onChange={(value) => set('voiceId', value)} options={voices.map((v) => ({ value: v.id, label: v.name }))} />
                <label htmlFor="human-rate">语速（0.5–2.0）</label>
                <InputNumber id="human-rate" min={0.5} max={2} step={0.05} value={form.speechRate} onChange={(value) => set('speechRate', value ?? 1)} />
                <label htmlFor="human-pitch">音高（0.5–2.0）</label>
                <InputNumber id="human-pitch" min={0.5} max={2} step={0.05} value={form.pitch} onChange={(value) => set('pitch', value ?? 1)} />
                <Space>
                  <Button size="small" onClick={() => setForm((prev) => ({ ...prev, speechRate: 1, pitch: 1 }))}>恢复默认</Button>
                </Space>
              </div>
            </Card>

            <Card id="knowledge" title="关联知识库">
              <Typography.Paragraph>可同时接入文档知识库与问答知识库。</Typography.Paragraph>
              <Checkbox.Group
                value={form.knowledgeBaseIds}
                onChange={(values) => set('knowledgeBaseIds', values as string[])}
                options={[...docKbs, ...qaKbs].map((kb) => ({ value: kb.id, label: `${kb.kbType === 'doc' ? '文档' : '问答'} · ${kb.name}` }))}
              />
            </Card>

            <Card id="dialogue" title="话术与讲解">
              <div style={{ display: 'grid', gap: 16 }}>
                <div><Typography.Text strong>唤醒词</Typography.Text>{wordEditor('唤醒词', form.wakeWords, (v) => set('wakeWords', v))}</div>
                <Divider style={{ margin: 0 }} />
                <div><Typography.Text strong>打断词</Typography.Text>{wordEditor('打断词', form.interruptWords, (v) => set('interruptWords', v))}</div>
                <Divider style={{ margin: 0 }} />
                <div><Typography.Text strong>开场白</Typography.Text>{lineEditor('开场白，≤200 字', form.greetings, (v) => set('greetings', v), 200)}</div>
                <Divider style={{ margin: 0 }} />
                <div><Typography.Text strong>等待词</Typography.Text>{lineEditor('等待词，≤20 字', form.waitingPhrases, (v) => set('waitingPhrases', v), 20)}</div>
                <Divider style={{ margin: 0 }} />
                <div className="hp-row" style={{ justifyContent: 'space-between' }}>
                  <div><Typography.Text strong>开启讲解模式</Typography.Text><Typography.Paragraph>开启后可配置讲解内容、触发词与关闭词。</Typography.Paragraph></div>
                  <Switch
                    checked={form.lectureMode.enabled}
                    onChange={(checked) => set('lectureMode', { ...form.lectureMode, enabled: checked })}
                  />
                </div>
                {form.lectureMode.enabled && (
                  <div style={{ display: 'grid', gap: 14 }}>
                    <div><Typography.Text strong>讲解内容（≤5000 字）</Typography.Text>
                      <Input.TextArea
                        rows={5}
                        maxLength={5000}
                        value={form.lectureMode.content}
                        onChange={(e) => set('lectureMode', { ...form.lectureMode, content: e.target.value })}
                      />
                    </div>
                    <div><Typography.Text strong>触发词</Typography.Text>{wordEditor('触发词', form.lectureMode.triggerWords, (v) => set('lectureMode', { ...form.lectureMode, triggerWords: v }))}</div>
                    <div><Typography.Text strong>关闭词</Typography.Text>{wordEditor('关闭词', form.lectureMode.closeWords, (v) => set('lectureMode', { ...form.lectureMode, closeWords: v }))}</div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DigitalHumanFormPage;
