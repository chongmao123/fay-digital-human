import React, { useMemo, useState } from 'react';
import {
  CloseOutlined,
  CodepenOutlined,
  FilePdfOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons';
import { Button, Card, Empty, Modal, Space, Tag, Typography } from 'antd';
import type { ResourceItem, ResourceType } from '@/types/digitalHuman';
import { DigitalHumanStage3D } from '@/components/DigitalHumanStage3D';
import { SpringSegmented } from '@/components/motion/SpringSegmented';

interface ResourceShowcasePanelProps {
  resources: ResourceItem[];
  activeResource: ResourceItem | null;
  mediaVolume: number;
  onSelectResource: (item: ResourceItem | null) => void;
  onSpeakExplanation: (text: string) => void;
  onStopExplanation: () => void;
}

/**
 * 对应技术方案 4.3.2 资源展示（二期）：
 * - 按“视频”、“文档”、“3D”分类展示
 * - 支持按上传日期升序/降序排列（默认升序）
 * - 支持视频（弹窗/背景播放切换）、PDF文档滚动查看、3D模型旋转缩放查看
 */
export const ResourceShowcasePanel: React.FC<ResourceShowcasePanelProps> = ({
  resources,
  activeResource,
  mediaVolume,
  onSelectResource,
  onSpeakExplanation,
  onStopExplanation,
}) => {
  const [category, setCategory] = useState<ResourceType>('video');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [videoDisplayMode, setVideoDisplayMode] = useState<'modal' | 'background'>('modal');

  const filtered = useMemo(() => {
    return resources
      .filter((r) => r.status === 'enabled' && r.resourceType === category)
      .sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return sortOrder === 'asc' ? diff : -diff;
      });
  }, [resources, category, sortOrder]);

  const handleOpen = (item: ResourceItem) => {
    onSelectResource(item);
    if (item.digitalHumanExplain && item.explainContent) {
      onSpeakExplanation(item.explainContent);
    }
  };

  const handleClose = () => {
    onStopExplanation();
    onSelectResource(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <SpringSegmented<ResourceType>
          value={category}
          onChange={setCategory}
          ariaLabel="资源类别"
          options={[
            { label: '视频', value: 'video', icon: <VideoCameraOutlined /> },
            { label: '文档', value: 'doc', icon: <FilePdfOutlined /> },
            { label: '3D', value: 'model3d', icon: <CodepenOutlined /> },
          ]}
        />
        <Button
          size="small"
          icon={sortOrder === 'asc' ? <SortAscendingOutlined /> : <SortDescendingOutlined />}
          onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
        >
          日期{sortOrder === 'asc' ? '升序' : '降序'}
        </Button>
      </div>

      {category === 'video' && (
        <Space size="small">
          <Typography.Text style={{ color: '#0A0C10', fontSize: 12 }}>视频呈现形式：</Typography.Text>
          <SpringSegmented<'modal' | 'background'>
            size="small"
            value={videoDisplayMode}
            onChange={setVideoDisplayMode}
            ariaLabel="视频呈现形式"
            options={[
              { label: '形式一：弹窗播放', value: 'modal' },
              { label: '形式二：背景播放', value: 'background' },
            ]}
          />
        </Space>
      )}

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360 }}>
        {filtered.length === 0 ? (
          <Empty description={<span style={{ color: '#0A0C10' }}>暂无该类型资源</span>} />
        ) : (
          filtered.map((item) => (
            <Card
              key={item.id}
              size="small"
              hoverable
              onClick={() => handleOpen(item)}
              style={{
                background: '#F6F8FB',
                borderColor: activeResource?.id === item.id ? '#38bdf8' : 'rgba(148,163,184,0.2)',
                color: '#0A0C10',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, color: '#0A0C10' }}>{item.name}</div>
                  <div style={{ fontSize: 12, color: '#0A0C10', marginTop: 4 }}>
                    {item.createdAt} · {item.fileFormat.toUpperCase()} · {item.fileSizeMb}MB
                  </div>
                </div>
                <Space>
                  {item.digitalHumanExplain && <Tag color="blue">含数字人讲解</Tag>}
                  <Button size="small" type="primary">
                    打开
                  </Button>
                </Space>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* 形式二：背景播放提示条 */}
      {activeResource?.resourceType === 'video' && videoDisplayMode === 'background' && (
        <div
          style={{
            padding: 12,
            borderRadius: 10,
            background: '#FFFFFF',
            border: '1px solid #38bdf8',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: '#2246D8', fontSize: 12 }}>
              背景视频播放中：{activeResource.name}（请说【关闭】返回上一级）
            </span>
            <Button size="small" icon={<CloseOutlined />} onClick={handleClose}>
              关闭
            </Button>
          </div>
          <video
            src={activeResource.fileUrl}
            controls
            autoPlay
            loop
            style={{ width: '100%', maxHeight: 160, borderRadius: 8 }}
            ref={(el) => {
              if (el) el.volume = mediaVolume / 100;
            }}
          />
        </div>
      )}

      {/* 弹窗查看器：视频形式一 / 文档 / 3D模型 */}
      <Modal
        open={
          Boolean(activeResource) &&
          !(activeResource?.resourceType === 'video' && videoDisplayMode === 'background')
        }
        onCancel={handleClose}
        width={780}
        title={activeResource?.name}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography.Text type="secondary">请说【关闭】返回上一级</Typography.Text>
            <Button type="primary" onClick={handleClose}>
              关闭
            </Button>
          </div>
        }
      >
        {activeResource?.resourceType === 'video' && (
          <div>
            <video
              src={activeResource.fileUrl}
              controls
              autoPlay
              loop
              style={{ width: '100%', maxHeight: 400, borderRadius: 8, background: '#000' }}
              ref={(el) => {
                if (el) el.volume = mediaVolume / 100;
              }}
              onPause={onStopExplanation}
              onPlay={() => {
                if (activeResource.digitalHumanExplain && activeResource.explainContent) {
                  onSpeakExplanation(activeResource.explainContent);
                }
              }}
            />
            {activeResource.digitalHumanExplain &&
              activeResource.driveMode === 'text' &&
              activeResource.explainContent && (
                <Card size="small" style={{ marginTop: 12, background: '#FFFFFF' }}>
                  <Typography.Text strong>数字人讲解词：</Typography.Text>
                  <Typography.Paragraph style={{ marginBottom: 0, marginTop: 4 }}>
                    {activeResource.explainContent}
                  </Typography.Paragraph>
                </Card>
              )}
          </div>
        )}

        {activeResource?.resourceType === 'doc' && (
          <div>
            <div
              style={{
                height: 360,
                overflowY: 'auto',
                padding: 20,
                background: '#f1f5f9',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
              }}
            >
              <Typography.Title level={5}>{activeResource.name}</Typography.Title>
              <Typography.Paragraph type="secondary">
                文档路径：{activeResource.fileUrl}（支持上下滑动查看 PDF 内容，接入真实后端文件流后可用 iframe / pdf.js 渲染）
              </Typography.Paragraph>
              <Typography.Paragraph>
                琥珀AI数字人系统文档资源预览区：系统采用前后端分离+本地+云端的部署模式，客户端支持资源自动更新、本地账号记忆与多模式交互。
              </Typography.Paragraph>
            </div>
            {activeResource.digitalHumanExplain && activeResource.explainContent && (
              <Card size="small" style={{ marginTop: 12 }}>
                <Typography.Text strong>数字人讲解词：</Typography.Text>
                <Typography.Paragraph style={{ marginBottom: 0, marginTop: 4 }}>
                  {activeResource.explainContent}
                </Typography.Paragraph>
              </Card>
            )}
          </div>
        )}

        {activeResource?.resourceType === 'model3d' && (
          <div>
            <div style={{ height: 360, borderRadius: 8, overflow: 'hidden' }}>
              <DigitalHumanStage3D
                animationState={activeResource.digitalHumanExplain ? 'explaining' : 'idle'}
                isSpeaking={activeResource.digitalHumanExplain}
                avatarRole="教育讲师"
                sceneName="展厅"
                interactiveOrbit
              />
            </div>
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 6 }}>
              提示：支持鼠标左键拖拽旋转、滚轮缩放查看 3D 模型（当前为 Three.js 交互底座，后续对接 FBX/OBJ Loader）。
            </Typography.Text>
            {activeResource.digitalHumanExplain && activeResource.explainContent && (
              <Card size="small" style={{ marginTop: 10 }}>
                <Typography.Text strong>数字人讲解词：</Typography.Text>
                <Typography.Paragraph style={{ marginBottom: 0, marginTop: 4 }}>
                  {activeResource.explainContent}
                </Typography.Paragraph>
              </Card>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
