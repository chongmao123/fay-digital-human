import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AppstoreOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
  RobotOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Button, message, Segmented, Space, Spin, Tag, Typography } from 'antd';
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
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#090d16',
        }}
      >
        <Spin size="large" tip="正在加载数字人舞台..." />
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: '#090d16',
      }}
    >
      {contextHolder}

      {/* 全屏 3D 数字人渲染层 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          paddingRight: menuCollapsed ? 0 : 'min(440px, 38vw)',
          transition: 'padding-right 0.3s ease',
        }}
      >
        <DigitalHumanStage3D
          animationState={dialogue.mode === 'lecture' ? 'explaining' : dialogue.state}
          isSpeaking={dialogue.isSpeaking}
          avatarRole={currentAvatar?.presetRole || currentAvatar?.name}
          sceneName={currentBackground?.name}
        />
      </div>

      {/* 左上角：日期与天气 */}
      <div style={{ position: 'absolute', top: 20, left: 20, zIndex: 20 }}>
        <DateWeatherWidget visible={settings.showDateWeather} />
      </div>

      {/* 左下角：当前角色与场景标签 */}
      <div style={{ position: 'absolute', left: 20, bottom: 20, zIndex: 20 }}>
        <Space>
          <Tag color="blue">{currentDigitalHuman.name}</Tag>
          <Tag color="geekblue">场景：{currentBackground?.name || '默认展厅'}</Tag>
        </Space>
      </div>

      {/* 右上角：展开/收起按钮 & 设置按钮 */}
      <div style={{ position: 'absolute', top: 20, right: 20, zIndex: 30 }}>
        <Space>
          {menuCollapsed && (
            <Button
              type="primary"
              icon={<MenuUnfoldOutlined />}
              onClick={() => setMenuCollapsed(false)}
            >
              展开菜单
            </Button>
          )}
          <Button
            icon={<SettingOutlined />}
            onClick={() => setSettingsOpen(true)}
            style={{
              background: 'rgba(15, 23, 42, 0.78)',
              color: '#f8fafc',
              borderColor: 'rgba(148,163,184,0.35)',
            }}
          >
            设置
          </Button>
        </Space>
      </div>

      {/* 4.3 菜单栏收起且开启字幕时，数字人全屏居中并在底部显示字幕 */}
      {menuCollapsed && settings.showSubtitles && dialogue.subtitleText && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 42,
            transform: 'translateX(-50%)',
            maxWidth: '72vw',
            padding: '12px 24px',
            borderRadius: 14,
            background: 'rgba(9, 13, 22, 0.82)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            color: '#f8fafc',
            fontSize: 18,
            textAlign: 'center',
            zIndex: 25,
          }}
        >
          {dialogue.subtitleText}
        </div>
      )}

      {/* 右侧交互菜单栏 */}
      {!menuCollapsed && (
        <div
          style={{
            position: 'absolute',
            top: 72,
            right: 20,
            bottom: 20,
            width: 'min(420px, 36vw)',
            minWidth: 320,
            zIndex: 25,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: 16,
            borderRadius: 16,
            background: 'rgba(15, 23, 42, 0.82)',
            backdropFilter: 'blur(14px)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            color: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography.Text strong style={{ color: '#f8fafc', fontSize: 15 }}>
              智能交互工作台
            </Typography.Text>
            <Button
              size="small"
              icon={<MenuFoldOutlined />}
              onClick={() => setMenuCollapsed(true)}
            >
              收起
            </Button>
          </div>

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
              { label: '数字人对话', value: 'dialogue', icon: <MessageOutlined /> },
              { label: '资源展示', value: 'resources', icon: <AppstoreOutlined /> },
              { label: '智能体', value: 'agents', icon: <RobotOutlined /> },
            ]}
          />

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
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
        </div>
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
    </div>
  );
};
