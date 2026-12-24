import React from 'react';
import { Button, Divider, Modal, Select, Slider, Space, Switch, Typography } from 'antd';
import { LogoutOutlined, SettingOutlined } from '@ant-design/icons';
import type { ClientSettings } from '@/types/client';
import type { DigitalHumanConfig } from '@/types/digitalHuman';
import { DEFAULT_TTS_VOICE, TTS_VOICE_OPTIONS } from '@/utils/voiceOptions';

interface ClientSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: ClientSettings;
  digitalHumans: DigitalHumanConfig[];
  onChangeSettings: (next: Partial<ClientSettings>, reloadRequired?: boolean) => void;
  onGoManagement: () => void;
  onExitClient: () => void;
}

/**
 * 对应技术方案 4.3.4 设置：
 * 切换数字人、开启/关闭字幕、开启/关闭日期、调节数字人音量和媒体音量、退出软件
 */
export const ClientSettingsModal: React.FC<ClientSettingsModalProps> = ({
  open,
  onClose,
  settings,
  digitalHumans,
  onChangeSettings,
  onGoManagement,
  onExitClient,
}) => {
  // 按系统数字人在前、用户数字人在后排序
  const sortedHumans = [...digitalHumans]
    .filter((d) => d.status === 'enabled')
    .sort((a, b) => {
      if (a.ownerType === b.ownerType) return 0;
      return a.ownerType === 'system' ? -1 : 1;
    });

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={460}
      title={
        <Space>
          <SettingOutlined />
          <span>客户端设置</span>
        </Space>
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%', paddingTop: 8 }}>
        <div>
          <Typography.Text strong>切换数字人</Typography.Text>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 6 }}>
            按系统数字人、用户数字人顺序展示，切换后重新载入客户端配置
          </Typography.Paragraph>
          <Select
            style={{ width: '100%' }}
            value={settings.selectedDigitalHumanId}
            onChange={(val) => onChangeSettings({ selectedDigitalHumanId: val }, true)}
            options={sortedHumans.map((d) => ({
              value: d.id,
              label: `${d.ownerType === 'system' ? '[系统]' : '[我的]'} ${d.name}`,
            }))}
          />
        </div>

        <div>
          <Typography.Text strong>语音包</Typography.Text>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 6 }}>
            使用微软 Edge 神经语音播报，切换后下一句立即生效
          </Typography.Paragraph>
          <Select
            style={{ width: '100%' }}
            value={settings.ttsVoice || DEFAULT_TTS_VOICE}
            onChange={(val) => onChangeSettings({ ttsVoice: val })}
            options={TTS_VOICE_OPTIONS.map((v) => ({
              value: v.id,
              label: `${v.gender === 'female' ? '女声' : '男声'} · ${v.name}（${v.style}）`,
            }))}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>开启字幕显示（菜单收起全屏时展示）</span>
          <Switch
            checked={settings.showSubtitles}
            onChange={(checked) => onChangeSettings({ showSubtitles: checked })}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>开启左上角日期与天气</span>
          <Switch
            checked={settings.showDateWeather}
            onChange={(checked) => onChangeSettings({ showDateWeather: checked })}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>数字人音量</span>
            <span>{settings.digitalHumanVolume}%</span>
          </div>
          <Slider
            min={0}
            max={100}
            value={settings.digitalHumanVolume}
            onChange={(val) => onChangeSettings({ digitalHumanVolume: val })}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>媒体音量</span>
            <span>{settings.mediaVolume}%</span>
          </div>
          <Slider
            min={0}
            max={100}
            value={settings.mediaVolume}
            onChange={(val) => onChangeSettings({ mediaVolume: val })}
          />
        </div>

        <Divider style={{ margin: '8px 0' }} />

        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button onClick={onGoManagement}>进入后台管理端</Button>
          <Button danger icon={<LogoutOutlined />} onClick={onExitClient}>
            退出软件
          </Button>
        </Space>
      </Space>
    </Modal>
  );
};
