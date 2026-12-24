import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Modal, Select, Slider, Space, Switch, Typography, message } from 'antd';
import { digitalHumanApi } from '@/api/digitalHuman';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { useAuth } from '@/contexts/AuthContext';
import type { ClientSettings } from '@/types/client';
import { clearClientCredential, loadClientSettings, saveClientSettings } from '@/utils/storage';
import { DEFAULT_TTS_VOICE, TTS_VOICE_OPTIONS } from '@/utils/voiceOptions';

const DEFAULT_SETTINGS: ClientSettings = {
  selectedDigitalHumanId: '',
  ttsVoice: DEFAULT_TTS_VOICE,
  showSubtitles: true,
  showDateWeather: true,
  digitalHumanVolume: 80,
  mediaVolume: 75,
};

export const ClientSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();
  const [settings, setSettings] = useState<ClientSettings>(() => loadClientSettings() ?? DEFAULT_SETTINGS);
  const [exitOpen, setExitOpen] = useState(false);
  const { data: digitalHumans = [] } = useQuery({ queryKey: ['digitalHumans'], queryFn: digitalHumanApi.list });

  const sortedHumans = useMemo(
    () =>
      [...digitalHumans]
        .filter((item) => item.status === 'enabled')
        .sort((a, b) => {
          if (a.ownerType === b.ownerType) return 0;
          return a.ownerType === 'system' ? -1 : 1;
        }),
    [digitalHumans],
  );

  const patch = (next: Partial<ClientSettings>) => {
    const merged = { ...settings, ...next };
    setSettings(merged);
    saveClientSettings(merged);
  };

  const handleExit = async () => {
    clearClientCredential();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <ClientPageShell
      eyebrow="CLIENT · C9 / SETTINGS"
      title="设置"
      subtitle="切换数字人、字幕与日期开关，分别调节数字人音量和媒体音量，或退出客户端。"
      state={<span className="hp-tag hp-tag--ok">设置会保存在本地浏览器</span>}
    >
      {contextHolder}
      <div className="hp-grid hp-grid--2">
        <Card className="hp-white-panel" title="切换数字人">
          <Typography.Paragraph>按顺序显示系统数字人与用户数字人；切换后重新载入系统。</Typography.Paragraph>
          <div style={{ display: 'grid', gap: 8 }}>
            {sortedHumans.map((human) => {
              const active = settings.selectedDigitalHumanId === human.id;
              return (
                <button
                  key={human.id}
                  type="button"
                  className="hp-btn"
                  onClick={() => {
                    patch({ selectedDigitalHumanId: human.id });
                    msgApi.success('已切换数字人，返回主舱后重新载入配置');
                  }}
                  style={{
                    height: 'auto',
                    minHeight: 58,
                    justifyContent: 'flex-start',
                    padding: '8px 12px',
                    background: active ? 'var(--hp-accent-soft)' : 'var(--hp-surface)',
                    borderColor: active ? 'var(--hp-ink)' : 'var(--hp-line-2)',
                  }}
                >
                  <Avatar>{human.name.slice(0, 1)}</Avatar>
                  <span style={{ textAlign: 'left' }}>
                    <b style={{ display: 'block' }}>{human.name}</b>
                    <small>{human.ownerType === 'system' ? '系统数字人' : `用户 · ${human.ownerUsername}`}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 14 }}>
            <Typography.Text strong>快速选择</Typography.Text>
            <Select
              style={{ width: '100%', marginTop: 6 }}
              value={settings.selectedDigitalHumanId || undefined}
              placeholder="请选择数字人"
              onChange={(value) => patch({ selectedDigitalHumanId: value })}
              options={sortedHumans.map((human) => ({ value: human.id, label: human.name }))}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <Typography.Text strong>语音包</Typography.Text>
            <Select
              style={{ width: '100%', marginTop: 6 }}
              value={settings.ttsVoice || DEFAULT_TTS_VOICE}
              onChange={(value) => {
                patch({ ttsVoice: value });
                msgApi.success('语音包已切换，返回客户端后生效');
              }}
              options={TTS_VOICE_OPTIONS.map((v) => ({
                value: v.id,
                label: `${v.gender === 'female' ? '女声' : '男声'} · ${v.name}（${v.style}）`,
              }))}
            />
            <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 6, marginBottom: 0 }}>
              使用微软 Edge 神经语音播报，下一句开始生效
            </Typography.Paragraph>
          </div>
        </Card>

        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          <Card className="hp-white-panel" title="字幕与日期">
            <div className="hp-row" style={{ justifyContent: 'space-between', padding: '10px 0' }}>
              <span>开启字幕（菜单收起后显示）</span>
              <Switch checked={settings.showSubtitles} onChange={(checked) => patch({ showSubtitles: checked })} />
            </div>
            <div className="hp-row" style={{ justifyContent: 'space-between', padding: '10px 0' }}>
              <span>开启左上角日期天气</span>
              <Switch checked={settings.showDateWeather} onChange={(checked) => patch({ showDateWeather: checked })} />
            </div>
          </Card>

          <Card className="hp-white-panel" title="音量">
            <Typography.Text>数字人音量</Typography.Text>
            <Slider min={0} max={100} value={settings.digitalHumanVolume} onChange={(value) => patch({ digitalHumanVolume: value })} />
            <Typography.Text>媒体音量</Typography.Text>
            <Slider min={0} max={100} value={settings.mediaVolume} onChange={(value) => patch({ mediaVolume: value })} />
          </Card>

          <Card className="hp-white-panel" title="退出">
            <Space wrap>
              <Button onClick={() => navigate('/admin')}>进入后台管理端</Button>
              <Button danger onClick={() => setExitOpen(true)}>退出软件</Button>
            </Space>
          </Card>
        </div>
      </div>

      <Modal open={exitOpen} onCancel={() => setExitOpen(false)} onOk={handleExit} okText="确认退出" cancelText="取消" title="退出软件？">
        <Typography.Paragraph>退出后将结束正在进行的对话，并回到登录页。</Typography.Paragraph>
      </Modal>
    </ClientPageShell>
  );
};

export default ClientSettingsPage;
