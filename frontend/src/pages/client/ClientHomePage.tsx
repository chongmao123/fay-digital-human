import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AppstoreOutlined,
  MenuFoldOutlined,
  MessageOutlined,
  QuestionCircleOutlined,
  RobotOutlined,
  SettingOutlined,
  SlidersOutlined,
} from '@ant-design/icons';
import { Button, message, Result, Segmented, Spin } from 'antd';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/client-home.css';
import '@/styles/dialogue.css';
import { digitalHumanApi } from '@/api/digitalHuman';
import { assetsApi } from '@/api/assets';
import { resourcesApi } from '@/api/resources';
import { agentsApi } from '@/api/agents';
import { useAuth } from '@/contexts/AuthContext';
import type { ClientModule, ClientSettings } from '@/types/client';
import type { ResourceItem } from '@/types/digitalHuman';
import { loadClientSettings, saveClientSettings } from '@/utils/storage';
import { ClientStage } from '@/components/client/ClientStage';
import { DateWeatherWidget } from '@/components/client/DateWeatherWidget';
import { ClientSettingsModal } from '@/components/client/ClientSettingsModal';
import { DialoguePanel } from '@/components/client/DialoguePanel';
import { ResourceShowcasePanel } from '@/components/client/ResourceShowcasePanel';
import { AgentShowcasePanel } from '@/components/client/AgentShowcasePanel';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useDigitalHumanDialogue, type DialogueSnapshot } from '@/hooks/useDigitalHumanDialogue';
import type { ParsedVoiceCommand } from '@/utils/voiceCommands';
import { DEFAULT_TTS_VOICE } from '@/utils/voiceOptions';

const DEFAULT_SETTINGS: ClientSettings = {
  selectedDigitalHumanId: '',
  ttsVoice: DEFAULT_TTS_VOICE,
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
export const ClientHomePage: React.FC<{ memory: React.RefObject<DialogueSnapshot | null> }> = ({ memory }) => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [msgApi, contextHolder] = message.useMessage();

  const [activeModule, setActiveModule] = useState<ClientModule>('dialogue');
  const [menuCollapsed, setMenuCollapsed] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeResource, setActiveResource] = useState<ResourceItem | null>(null);
  const [settings, setSettings] = useState<ClientSettings>(() => loadClientSettings() ?? DEFAULT_SETTINGS);

  const humans = useQuery({
    queryKey: ['digitalHumans'],
    queryFn: digitalHumanApi.list,
    retry: false,
  });
  const { data: digitalHumans = [] } = humans;
  const { data: backgrounds = [] } = useQuery({
    queryKey: ['backgrounds'],
    queryFn: assetsApi.listBackgrounds,
  });
  const resourceQuery = useQuery({ queryKey: ['resources'], queryFn: () => resourcesApi.list() });
  const agentQuery = useQuery({ queryKey: ['agents'], queryFn: agentsApi.list });
  const moduleQuery = activeModule === 'resources' ? resourceQuery : activeModule === 'agents' ? agentQuery : null;

  const currentDigitalHuman = useMemo(() => {
    const enabled = digitalHumans
      .filter((d) => d.status === 'enabled')
      .sort((a, b) => (a.ownerType === b.ownerType ? 0 : a.ownerType === 'system' ? -1 : 1));
    if (enabled.length === 0) return null;
    return enabled.find((d) => d.id === settings.selectedDigitalHumanId) ?? enabled[0];
  }, [digitalHumans, settings.selectedDigitalHumanId]);

  const currentBackground = useMemo(
    () => backgrounds.find((b) => b.id === currentDigitalHuman?.backgroundId),
    [backgrounds, currentDigitalHuman],
  );

  const handleOpenResource = useCallback((item: ResourceItem) => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setPresenting(false);
    setMenuCollapsed(false);
    setActiveResource(item);
    setActiveModule('resources');
  }, []);

  const handleVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand, recentResources: ResourceItem[]) => {
      if (cmd.type === 'open_module') {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
        setPresenting(false);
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
          resourceQuery.data?.find((r) => r.status === 'enabled' && r.name.includes(cmd.name));
        if (matched) handleOpenResource(matched);
      }
    },
    [handleOpenResource, msgApi, resourceQuery.data],
  );

  const dialogue = useDigitalHumanDialogue({
    memory,
    digitalHuman: currentDigitalHuman,
    volume: settings.digitalHumanVolume,
    ttsVoice: settings.ttsVoice || DEFAULT_TTS_VOICE,
    disabled: activeModule !== 'dialogue',
    onVoiceCommand: handleVoiceCommand,
  });

  const voice = useVoiceInput(dialogue.handleUserInput);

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
    await logout();
    navigate('/login', { replace: true });
  };

  const { speakText, stopSpeech } = dialogue;
  // 从问答关联资源和资源列表打开时都讲解一次。视频由播放、暂停事件驱动。
  useEffect(() => {
    if (activeModule !== 'resources' || !activeResource || activeResource.resourceType === 'video') return;
    if (!activeResource.digitalHumanExplain || !activeResource.explainContent) return;
    void speakText(activeResource.explainContent);
    return stopSpeech;
  }, [activeModule, activeResource, speakText, stopSpeech]);

  if (humans.isLoading) {
    return (
      <div className="amber-wait" role="status">
        <Spin size="large" />
        正在加载数字人舞台…
      </div>
    );
  }

  if (!currentDigitalHuman) {
    const offline = humans.fetchStatus === 'paused';
    const error = offline || humans.isError;
    return (
      <main className="amber-wait">
        <Result status={error ? 'warning' : 'info'}
          title={error ? '无法加载数字人' : '暂无已启用的数字人'}
          subTitle={offline ? '网络已断开，恢复连接后会自动重试。' : error
            ? '请检查网络或后台服务，恢复后再试。' : '请在管理端启用数字人，或联系管理员。'}
          extra={[
            <Button key="retry" type="primary" onClick={() => humans.refetch()} loading={humans.isFetching}>重新加载</Button>,
            <Button key="admin" onClick={() => navigate('/admin')}>管理端</Button>,
            <Button key="logout" onClick={handleExitClient}>退出登录</Button>,
          ]}
        />
      </main>
    );
  }

  return (
    <main className="amber-client" data-collapsed={menuCollapsed || presenting} data-presenting={presenting} data-scene={currentBackground?.name}>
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
          <button type="button" onClick={() => { voice.cancel(); setSettingsOpen(true); }} aria-label="快速设置" title="快速设置">
            <SlidersOutlined /><span>快速设置</span>
          </button>
        </nav>
      </header>

      <ClientStage human={currentDigitalHuman} scene={currentBackground?.name} dialogue={dialogue}
        collapsed={menuCollapsed} presenting={presenting} onPresent={setPresenting}
        onExpand={() => setMenuCollapsed(false)} showSubtitles={settings.showSubtitles}
        voice={voice} onSubtitles={(showSubtitles) => handleChangeSettings({ showSubtitles })}
        inDialogue={activeModule === 'dialogue'} />

      {!menuCollapsed && !presenting && (
        <aside className="amber-dock" aria-label="智能交互工作台">
          <div className="amber-tabs">
            <Segmented<ClientModule>
              block
              value={activeModule}
              onChange={(val) => {
                voice.cancel();
                dialogue.stopSpeech();
                setActiveResource(null);
                setActiveModule(val);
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
                dialogue={dialogue}
                voice={voice}
                onOpenResource={handleOpenResource}
              />
            )}
            {moduleQuery && !moduleQuery.data && (
              moduleQuery.isLoading ? <Spin /> :
                <Result status="warning" title={activeModule === 'resources' ? '资源加载失败' : '智能体加载失败'}
                  extra={<Button onClick={() => moduleQuery.refetch()}>重新加载</Button>} />
            )}
            {activeModule === 'resources' && resourceQuery.data && (
              <ResourceShowcasePanel
                resources={resourceQuery.data}
                activeResource={activeResource}
                mediaVolume={settings.mediaVolume}
                onSelectResource={setActiveResource}
                onSpeakExplanation={speakText}
                onStopExplanation={stopSpeech}
                speechCue={dialogue.speechCue}
              />
            )}
            {activeModule === 'agents' && agentQuery.data && (
              <AgentShowcasePanel agents={agentQuery.data} onSpeakText={speakText} onStop={stopSpeech} />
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
        onPreview={() => {
          if (dialogue.state === 'thinking' || dialogue.state === 'replying') dialogue.interrupt();
          else dialogue.stopSpeech();
        }}
        onGoManagement={() => navigate('/admin')}
        onExitClient={handleExitClient}
      />
    </main>
  );
};
