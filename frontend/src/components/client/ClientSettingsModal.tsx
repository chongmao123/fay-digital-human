import React from 'react';
import { VoicePreview } from './VoicePreview';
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
  onPreview: () => void;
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
  onPreview,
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
      <Space orientation="vertical" size="middle" style={{ width: '100%', paddingTop: 8 }}>
        <div>
          <Typography.Text strong>切换数字人</Typography.Text>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 6 }}>
            切换后将重新加载数字人和场景。
          </Typography.Paragraph>
          <Select
            style={{ width: '100%' }}
            aria-label="切换数字人"
            value={sortedHumans.find((d) => d.id === settings.selectedDigitalHumanId)?.id ?? sortedHumans[0]?.id}
            onChange={(val) => onChangeSettings({ selectedDigitalHumanId: val }, true)}
            options={sortedHumans.map((d) => ({
              value: d.id,
              label: `${d.ownerType === 'system' ? '[系统]' : '[我的]'} ${d.name}`,
            }))}
          />
        </div>

        <div>
          <Typography.Text strong>语音包</Typography.Text>
          <Select
            aria-label="语音包"
            style={{ width: '100%' }}
            value={settings.ttsVoice || DEFAULT_TTS_VOICE}
            onChange={(val) => onChangeSettings({ ttsVoice: val })}
            options={TTS_VOICE_OPTIONS.map((v) => ({
              value: v.id,
              label: `${v.gender === 'female' ? '女声' : '男声'} · ${v.name}（${v.style}）`,
            }))}
          />
          {open && <VoicePreview settings={settings} onPreview={onPreview}
            human={sortedHumans.find((d) => d.id === settings.selectedDigitalHumanId) ?? sortedHumans[0]} />}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>收起菜单时显示字幕</span>
          <Switch
            aria-label="收起菜单时显示字幕"
            checked={settings.showSubtitles}
            onChange={(checked) => onChangeSettings({ showSubtitles: checked })}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>显示日期与天气</span>
          <Switch
            aria-label="显示日期与天气"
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
            ariaLabelForHandle="数字人音量"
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
            ariaLabelForHandle="媒体音量"
            min={0}
            max={100}
            value={settings.mediaVolume}
            onChange={(val) => onChangeSettings({ mediaVolume: val })}
          />
        </div>

        <Divider style={{ margin: '8px 0' }} />

        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button onClick={onGoManagement}>进入后台</Button>
          <Button danger icon={<LogoutOutlined />} onClick={onExitClient}>
            退出登录
          </Button>
        </Space>
      </Space>
    </Modal>
  );
};
