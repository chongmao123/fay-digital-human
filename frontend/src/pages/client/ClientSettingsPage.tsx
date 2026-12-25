import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Modal, Select, Slider, Spin, Switch, message } from 'antd';
import {
  ArrowRightOutlined, CheckCircleFilled, CloudOutlined, DesktopOutlined, LogoutOutlined,
  MessageOutlined, SoundOutlined, TeamOutlined,
} from '@ant-design/icons';
import { digitalHumanApi } from '@/api/digitalHuman';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { VoicePreview } from '@/components/client/VoicePreview';
import { useAuth } from '@/contexts/AuthContext';
import type { ClientSettings } from '@/types/client';
import { loadClientSettings, saveClientSettings } from '@/utils/storage';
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
  const { data: digitalHumans = [], isLoading, isError, refetch } = useQuery({ queryKey: ['digitalHumans'], queryFn: digitalHumanApi.list });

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
    await logout();
    navigate('/login', { replace: true });
  };

  // 与主界面的默认展示一致，未选择时不写入本地配置。
  const displayedHuman = sortedHumans.find((human) => human.id === settings.selectedDigitalHumanId) ?? sortedHumans[0];

  return (
    <ClientPageShell
      title="客户端设置"
      subtitle="更改会自动保存在当前浏览器中。"
      actions={
        <div className="ap-account">
          <button type="button" className="ap-button" onClick={() => navigate('/admin')}>进入管理端<ArrowRightOutlined /></button>
          <button type="button" className="ap-button ap-exit" onClick={() => setExitOpen(true)}><LogoutOutlined />退出登录</button>
        </div>
      }
    >
      {contextHolder}
      <div className="ap-settings">
        <section className="ap-panel ap-humans">
          <h2><TeamOutlined />切换数字人</h2>
          <p>返回对话后即可使用所选数字人。</p>
          <Select
            aria-label="快速选择数字人"
            value={displayedHuman?.id}
            placeholder="快速选择数字人"
            loading={isLoading}
            showSearch={{ optionFilterProp: 'label' }}
            onChange={(value) => patch({ selectedDigitalHumanId: value })}
            options={sortedHumans.map((human) => ({ value: human.id, label: human.name }))}
          />
          {isLoading ? <Spin /> : isError ? (
            <button className="ap-button" type="button" onClick={() => refetch()}>加载失败，重新加载</button>
          ) : !sortedHumans.length && <p>暂无可用数字人</p>}
          <div className="ap-human-list">
            {sortedHumans.map((human) => {
              const active = displayedHuman?.id === human.id;
              return (
                <button key={human.id} type="button" aria-pressed={active}
                  onClick={() => {
                    patch({ selectedDigitalHumanId: human.id });
                    msgApi.success('已切换数字人，返回对话后重新载入配置');
                  }}
                >
                  <span className="ap-human-avatar" aria-hidden="true">
                    {human.name.slice(0, 1)}
                    {human.previewUrl && <img src={human.previewUrl} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}
                  </span>
                  <span>
                    <strong>{human.name}</strong>
                    {human.description || (human.ownerType === 'system' ? '系统数字人' : `用户 · ${human.ownerUsername}`)}
                    {active && human.wakeWords[0]?.word && <small>唤醒词「{human.wakeWords[0].word}」</small>}
                  </span>
                  {active ? <CheckCircleFilled /> : <span className="ap-unchecked" />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="ap-panel ap-display">
          <h2><DesktopOutlined />界面显示</h2>
          <div>
            <MessageOutlined />
            <span><strong>对话字幕</strong>收起菜单后显示数字人回复</span>
            <Switch aria-label="对话字幕" checked={settings.showSubtitles} onChange={(checked) => patch({ showSubtitles: checked })} />
          </div>
          <div>
            <CloudOutlined />
            <span><strong>日期与天气</strong>在主界面左上角显示</span>
            <Switch aria-label="日期与天气" checked={settings.showDateWeather} onChange={(checked) => patch({ showDateWeather: checked })} />
          </div>
        </section>

        <section className="ap-panel ap-audio">
          <h2><SoundOutlined />声音与音量</h2>
          <div className="ap-voice">
            <span>语音包</span>
            <Select
              aria-label="语音包"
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
          </div>
          <VoicePreview settings={settings} human={displayedHuman} />
          <div>数字人音量<output>{settings.digitalHumanVolume}%</output></div>
          <Slider min={0} max={100} ariaLabelForHandle="数字人音量" value={settings.digitalHumanVolume}
            onChange={(value) => patch({ digitalHumanVolume: value })} />
          <div>媒体音量<output>{settings.mediaVolume}%</output></div>
          <Slider min={0} max={100} ariaLabelForHandle="媒体音量" value={settings.mediaVolume}
            onChange={(value) => patch({ mediaVolume: value })} />
        </section>
      </div>

      <Modal open={exitOpen} onCancel={() => setExitOpen(false)} onOk={handleExit} okText="确认退出"
        okButtonProps={{ danger: true }} cancelText="取消" title="确认退出登录？" centered>
        <p>退出后将结束正在进行的对话，并回到登录页。</p>
      </Modal>
    </ClientPageShell>
  );
};

export default ClientSettingsPage;
