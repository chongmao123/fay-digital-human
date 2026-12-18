import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Input,
  InputNumber,
  Select,
  Slider,
  Space,
  Switch,
  Typography,
  message,
} from 'antd';
import { assetsApi } from '@/api/assets';
import { digitalHumanApi } from '@/api/digitalHuman';
import { knowledgeApi } from '@/api/knowledge';
import type { DigitalHumanConfig, TriggerWordItem } from '@/types/digitalHuman';

const GROUPS = [
  { id: 'basic', label: '基本', count: 4 },
  { id: 'appearance', label: '外观', count: 2 },
  { id: 'voice', label: '声音', count: 4 },
  { id: 'knowledge', label: '知识', count: 1 },
  { id: 'dialogue', label: '话术与讲解', count: 6 },
];

const emptyWord = (): TriggerWordItem => ({ word: '', sensitivity: 0.6 });

export const DigitalHumanFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [msgApi, contextHolder] = message.useMessage();
  const { data: digitalHumans = [] } = useQuery({ queryKey: ['digitalHumans'], queryFn: digitalHumanApi.list });
  const { data: avatars = [] } = useQuery({ queryKey: ['avatars'], queryFn: assetsApi.listAvatars });
  const { data: backgrounds = [] } = useQuery({ queryKey: ['backgrounds'], queryFn: assetsApi.listBackgrounds });
  const { data: voices = [] } = useQuery({ queryKey: ['voices'], queryFn: assetsApi.listVoices });
  const { data: docKbs = [] } = useQuery({ queryKey: ['knowledgeBases', 'doc'], queryFn: () => knowledgeApi.list('doc') });
  const { data: qaKbs = [] } = useQuery({ queryKey: ['knowledgeBases', 'qa'], queryFn: () => knowledgeApi.list('qa') });

  const existing = useMemo(() => digitalHumans.find((item) => item.id === id), [digitalHumans, id]);

  const [form, setForm] = useState<DigitalHumanConfig>(() => ({
    id: '',
    ownerType: 'system',
    ownerUsername: '系统管理员',
    previewUrl: '',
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
      ownerType: form.ownerType,
      ownerUsername: form.ownerUsername,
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
      navigate('/admin/digital-humans');
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : '保存失败');
    }
  };

  const wordEditor = (label: string, words: TriggerWordItem[], onChange: (next: TriggerWordItem[]) => void) => (
    <div style={{ display: 'grid', gap: 8 }}>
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
      <Button size="small" onClick={() => onChange([...words, emptyWord()])}>+ 添加</Button>
    </div>
  );

  const lineEditor = (label: string, lines: string[], onChange: (next: string[]) => void, maxLength: number) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {lines.map((line, index) => (
        <Space key={`${label}-${index}`} style={{ width: '100%' }}>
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
      <Button size="small" onClick={() => onChange([...lines, ''])}>+ 添加</Button>
    </div>
  );

  return (
    <div className="hp-client-body" style={{ paddingTop: 0 }}>
      {contextHolder}
      <div className="hp-client-wrap">
        <div className="hp-page-head">
          <div>
            <div className="hp-eyebrow">ADMIN · A4 / DIGITAL HUMAN FORM</div>
            <h1 className="hp-page-title" style={{ marginTop: 6 }}>{id ? '编辑数字人' : '添加数字人'}</h1>
            <p className="hp-page-sub">按基本、外观、声音、知识、话术与讲解五组配置。字段规格来自技术方案 5.3。</p>
          </div>
          <Space wrap>
            <Link to="/admin/digital-humans"><Button>取消</Button></Link>
            <Button type="primary" onClick={save}>保存数字人</Button>
          </Space>
        </div>

        <div className="hp-viewer-grid" style={{ gridTemplateColumns: '214px minmax(0,1fr)' }}>
          <Card className="hp-white-panel" style={{ position: 'sticky', top: 14 }}>
            <Typography.Text strong>表单分组</Typography.Text>
            <div style={{ display: 'grid', gap: 4, marginTop: 10 }}>
              {GROUPS.map((group) => (
                <a key={group.id} href={`#${group.id}`} className="hp-btn hp-btn--sm" style={{ justifyContent: 'space-between' }}>
                  <span>{group.label}</span><span className="hp-mono">{group.count}</span>
                </a>
              ))}
            </div>
          </Card>

          <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
            <Card className="hp-white-panel" id="basic" title="基本">
              <div className="hp-form-grid">
                <label>预览图 URL</label>
                <Input value={form.previewUrl} onChange={(e) => set('previewUrl', e.target.value)} placeholder="jpg / jpeg / png · ≤2MB" />
                <label>名称</label>
                <Input value={form.name} maxLength={10} onChange={(e) => set('name', e.target.value)} placeholder="≤10 字，必填" />
                <label>描述</label>
                <Input value={form.description ?? ''} maxLength={50} onChange={(e) => set('description', e.target.value)} placeholder="≤50 字，选填" />
                <label>设定</label>
                <Input.TextArea rows={5} value={form.persona} maxLength={2000} onChange={(e) => set('persona', e.target.value)} placeholder="≤2000 字" />
                <label>归属</label>
                <Select
                  value={form.ownerType}
                  onChange={(value) => set('ownerType', value)}
                  options={[{ value: 'system', label: '系统数字人' }, { value: 'user', label: '用户数字人' }]}
                />
              </div>
            </Card>

            <Card className="hp-white-panel" id="appearance" title="外观">
              <div className="hp-form-grid">
                <label>形象</label>
                <Select value={form.avatarId} onChange={(value) => set('avatarId', value)} options={avatars.map((a) => ({ value: a.id, label: a.name }))} />
                <label>背景</label>
                <Select value={form.backgroundId} onChange={(value) => set('backgroundId', value)} options={backgrounds.map((b) => ({ value: b.id, label: b.name }))} />
              </div>
            </Card>

            <Card className="hp-white-panel" id="voice" title="声音">
              <div className="hp-form-grid">
                <label>音色</label>
                <Select value={form.voiceId} onChange={(value) => set('voiceId', value)} options={voices.map((v) => ({ value: v.id, label: v.name }))} />
                <label>语速（0.5–2.0）</label>
                <InputNumber min={0.5} max={2} step={0.05} value={form.speechRate} onChange={(value) => set('speechRate', value ?? 1)} />
                <label>音高（0.5–2.0）</label>
                <InputNumber min={0.5} max={2} step={0.05} value={form.pitch} onChange={(value) => set('pitch', value ?? 1)} />
                <Space>
                  <Button size="small" onClick={() => setForm((prev) => ({ ...prev, speechRate: 1, pitch: 1 }))}>恢复默认</Button>
                </Space>
              </div>
            </Card>

            <Card className="hp-white-panel" id="knowledge" title="知识">
              <Typography.Paragraph>可同时接入文档知识库与问答知识库。</Typography.Paragraph>
              <Checkbox.Group
                value={form.knowledgeBaseIds}
                onChange={(values) => set('knowledgeBaseIds', values as string[])}
                options={[...docKbs, ...qaKbs].map((kb) => ({ value: kb.id, label: `${kb.kbType === 'doc' ? '文档' : '问答'} · ${kb.name}` }))}
              />
            </Card>

            <Card className="hp-white-panel" id="dialogue" title="话术与讲解">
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
};

export default DigitalHumanFormPage;
