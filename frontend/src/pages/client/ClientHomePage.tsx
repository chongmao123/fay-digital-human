import React, { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AppstoreOutlined,
  EnvironmentOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
  QuestionCircleOutlined,
  RobotOutlined,
  SettingOutlined,
  SlidersOutlined,
} from '@ant-design/icons';
import { message, Segmented, Spin } from 'antd';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/client-home.css';
import { digitalHumanApi } from '@/api/digitalHuman';
import { assetsApi } from '@/api/assets';
import { resourcesApi } from '@/api/resources';
import { agentsApi } from '@/api/agents';
import { useAuth } from '@/contexts/AuthContext';
import type { ClientModule, ClientSettings } from '@/types/client';
import type { ResourceItem } from '@/types/digitalHuman';
import { clearClientCredential, loadClientSettings, saveClientSettings } from '@/utils/storage';
import { DigitalHumanStage3D } from '@/components/DigitalHumanStage3D';
import { DateWeatherWidget } from '@/components/client/DateWeatherWidget';
import { ClientSettingsModal } from '@/components/client/ClientSettingsModal';
import { DialoguePanel } from '@/components/client/DialoguePanel';
import { ResourceShowcasePanel } from '@/components/client/ResourceShowcasePanel';
import { AgentShowcasePanel } from '@/components/client/AgentShowcasePanel';
import { useDigitalHumanDialogue } from '@/hooks/useDigitalHumanDialogue';
import type { ParsedVoiceCommand } from '@/utils/voiceCommands';

const DEFAULT_SETTINGS: ClientSettings = {
  selectedDigitalHumanId: '',
  showSubtitles: true,
  showDateWeather: true,
  digitalHumanVolume: 80,
  mediaVolume: 75,
};

/**
 * 对应技术方案 第四章 客户端主界面：
 * - 左上角日期天气
 * - 右上角设置按钮
 * - 中部 3D 数字人舞台 + 菜单栏（数字人对话 / 资源展示 / 智能体）
 * - 点击收起按钮后全屏居中数字人并显示字幕
 */
export const ClientHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();

  const [activeModule, setActiveModule] = useState<ClientModule>('dialogue');
  const [menuCollapsed, setMenuCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeResource, setActiveResource] = useState<ResourceItem | null>(null);
  const [settings, setSettings] = useState<ClientSettings>(() => loadClientSettings() ?? DEFAULT_SETTINGS);

  const { data: digitalHumans = [], isLoading } = useQuery({
    queryKey: ['digitalHumans'],
    queryFn: digitalHumanApi.list,
  });
  const { data: avatars = [] } = useQuery({ queryKey: ['avatars'], queryFn: assetsApi.listAvatars });
  const { data: backgrounds = [] } = useQuery({
    queryKey: ['backgrounds'],
    queryFn: assetsApi.listBackgrounds,
  });
  const { data: resources = [] } = useQuery({ queryKey: ['resources'], queryFn: () => resourcesApi.list() });
  const { data: agents = [] } = useQuery({ queryKey: ['agents'], queryFn: agentsApi.list });

  const currentDigitalHuman = useMemo(() => {
    const enabled = digitalHumans
      .filter((d) => d.status === 'enabled')
      .sort((a, b) => (a.ownerType === b.ownerType ? 0 : a.ownerType === 'system' ? -1 : 1));
    if (enabled.length === 0) return null;
    return enabled.find((d) => d.id === settings.selectedDigitalHumanId) ?? enabled[0];
  }, [digitalHumans, settings.selectedDigitalHumanId]);

  const currentAvatar = useMemo(
    () => avatars.find((a) => a.id === currentDigitalHuman?.avatarId),
    [avatars, currentDigitalHuman],
  );
  const currentBackground = useMemo(
    () => backgrounds.find((b) => b.id === currentDigitalHuman?.backgroundId),
    [backgrounds, currentDigitalHuman],
  );

  const handleOpenResource = useCallback((item: ResourceItem) => {
    setActiveResource(item);
    setActiveModule('resources');
  }, []);

  const handleVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand, recentResources: ResourceItem[]) => {
      if (cmd.type === 'open_module') {
        setActiveModule(cmd.module);
        setMenuCollapsed(false);
        return;
      }
      if (cmd.type === 'close') {
        setActiveResource(null);
        return;
      }
      if (cmd.type === 'set_volume') {
        setSettings((prev) => {
          const next = { ...prev, mediaVolume: cmd.volume };
          saveClientSettings(next);
          return next;
        });
        msgApi.info(`媒体音量已调节至 ${cmd.volume}%`);
        return;
      }
      if (cmd.type === 'open_single_resource' && recentResources[0]) {
        handleOpenResource(recentResources[0]);
        return;
      }
      if (cmd.type === 'open_resource_index' && recentResources[cmd.index]) {
        handleOpenResource(recentResources[cmd.index]);
        return;
      }
      if (cmd.type === 'open_resource_name') {
        const matched =
          recentResources.find((r) => r.name.includes(cmd.name)) ??
          resources.find((r) => r.status === 'enabled' && r.name.includes(cmd.name));
        if (matched) handleOpenResource(matched);
      }
    },
    [handleOpenResource, msgApi, resources],
  );

  const dialogue = useDigitalHumanDialogue({
    digitalHuman: currentDigitalHuman,
    volume: settings.digitalHumanVolume,
    disabled: activeModule === 'resources',
    onVoiceCommand: handleVoiceCommand,
  });

  const handleChangeSettings = (patch: Partial<ClientSettings>, reloadRequired?: boolean) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveClientSettings(next);
    if (reloadRequired) {
      msgApi.success('已切换数字人，正在重新载入配置...');
      setSettingsOpen(false);
      navigate('/client/loading');
    }
  };

  const handleExitClient = async () => {
    clearClientCredential();
    await logout();
    navigate('/login', { replace: true });
  };

  const speakExplanation = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.volume = settings.digitalHumanVolume / 100;
    window.speechSynthesis.speak(utter);
  };

  const stopExplanation = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  if (isLoading || !currentDigitalHuman) {
    return (
      <div className="amber-wait" role="status">
        <Spin size="large" />
        正在加载数字人舞台…
      </div>
    );
  }

  return (
    <main className="amber-client" data-collapsed={menuCollapsed} data-scene={currentBackground?.name}>
      {contextHolder}

      <header className="amber-topbar">
        <div className="amber-identity">
          <img src={amberMark} alt="" width="36" height="36" />
          <span>琥珀 AI 数字人</span>
        </div>
        <DateWeatherWidget visible={settings.showDateWeather} />
        <nav aria-label="客户端导航">
          <Link to="/client/resources" aria-label="资源库" title="资源库"><AppstoreOutlined /><span>资源库</span></Link>
          <Link to="/client/agents" aria-label="智能体" title="智能体"><RobotOutlined /><span>智能体</span></Link>
          <Link to="/client/rules" aria-label="使用说明" title="使用说明"><QuestionCircleOutlined /><span>使用说明</span></Link>
          <Link to="/client/settings" aria-label="设置" title="设置"><SettingOutlined /><span>设置</span></Link>
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label="快速设置" title="快速设置">
            <SlidersOutlined /><span>快速设置</span>
          </button>
        </nav>
      </header>

      <div className="amber-scene">
        <div className="amber-stage" aria-label="数字人舞台">
          <DigitalHumanStage3D
            animationState={dialogue.mode === 'lecture' ? 'explaining' : dialogue.state}
            isSpeaking={dialogue.isSpeaking}
            avatarRole={currentAvatar?.presetRole || currentAvatar?.name}
            sceneName={currentBackground?.name}
          />
        </div>

        <div className="amber-persona">
          <strong>{currentDigitalHuman.name}</strong>
          <span><EnvironmentOutlined />{currentBackground?.name || '默认展厅'}</span>
        </div>

        {menuCollapsed && (
          <button type="button" className="amber-expand" onClick={() => setMenuCollapsed(false)}>
            <MenuUnfoldOutlined aria-hidden="true" />展开菜单
          </button>
        )}

        {menuCollapsed && settings.showSubtitles && dialogue.subtitleText && (
          <div className="amber-subtitle" role="status">{dialogue.subtitleText}</div>
        )}
      </div>

      {!menuCollapsed && (
        <aside className="amber-dock" aria-label="智能交互工作台">
          <div className="amber-tabs">
            <Segmented<ClientModule>
              block
              value={activeModule}
              onChange={(val) => {
                setActiveModule(val);
                if (val === 'dialogue') {
                  dialogue.wakeUp();
                }
              }}
              options={[
                { label: '数字人对话', value: 'dialogue', icon: <MessageOutlined aria-hidden="true" /> },
                { label: '资源展示', value: 'resources', icon: <AppstoreOutlined aria-hidden="true" /> },
                { label: '智能体', value: 'agents', icon: <RobotOutlined aria-hidden="true" /> },
              ]}
            />
            <button type="button" title="收起菜单" aria-label="收起菜单" onClick={() => setMenuCollapsed(true)}>
              <MenuFoldOutlined aria-hidden="true" /><span>收起</span>
            </button>
          </div>

          <div className="amber-content" data-module={activeModule}>
            {activeModule === 'dialogue' && (
              <DialoguePanel
                digitalHuman={currentDigitalHuman}
                mode={dialogue.mode}
                state={dialogue.state}
                messages={dialogue.messages}
                listeningLeftSec={dialogue.listeningLeftSec}
                onSend={dialogue.handleUserInput}
                onWake={dialogue.wakeUp}
                onInterrupt={dialogue.interrupt}
                onStartLecture={dialogue.startLectureMode}
                onOpenResource={handleOpenResource}
              />
            )}
            {activeModule === 'resources' && (
              <ResourceShowcasePanel
                resources={resources}
                activeResource={activeResource}
                mediaVolume={settings.mediaVolume}
                onSelectResource={setActiveResource}
                onSpeakExplanation={speakExplanation}
                onStopExplanation={stopExplanation}
              />
            )}
            {activeModule === 'agents' && (
              <AgentShowcasePanel agents={agents} onSpeakText={speakExplanation} />
            )}
          </div>
        </aside>
      )}

      <ClientSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        digitalHumans={digitalHumans}
        onChangeSettings={handleChangeSettings}
        onGoManagement={() => navigate('/admin')}
        onExitClient={handleExitClient}
      />
    </main>
  );
};
