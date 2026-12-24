import React, { useMemo, useState } from 'react';
import {
  CloseOutlined,
  CodepenOutlined,
  FilePdfOutlined,
  RightOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons';
import { Button, Card, Empty, Modal, Segmented, Space, Typography } from 'antd';
import { ResourceCover } from './ClientMedia';
import { getResourceSource } from './resourceSource';
import type { ResourceItem, ResourceType } from '@/types/digitalHuman';
import { DigitalHumanStage3D } from '@/components/DigitalHumanStage3D';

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
  const source = activeResource && getResourceSource(activeResource.fileUrl);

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
        <Segmented<ResourceType>
          value={category}
          onChange={setCategory}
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
          <Typography.Text type="secondary">播放方式</Typography.Text>
          <Segmented<'modal' | 'background'>
            size="small"
            value={videoDisplayMode}
            onChange={setVideoDisplayMode}
            options={[
              { label: '弹窗播放', value: 'modal' },
              { label: '背景播放', value: 'background' },
            ]}
          />
        </Space>
      )}

      <div className="amber-tray">
        {filtered.length === 0 ? (
          <Empty description={<span style={{ color: '#0A0C10' }}>暂无该类型资源</span>} />
        ) : (
          filtered.map((item) => (
            <button
              type="button" key={item.id} aria-current={activeResource?.id === item.id}
              onClick={() => handleOpen(item)} aria-label={`打开${item.name}`}
            >
              <ResourceCover item={item} />
              <span>
                <strong>{item.name}</strong>
                <time title={item.createdAt}>{item.createdAt.slice(0, 10)}</time>
                <small>{item.fileFormat.toUpperCase()} · {item.fileSizeMb} MB{item.digitalHumanExplain && ' · 含讲解'}</small>
              </span>
              <RightOutlined aria-hidden="true" />
            </button>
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
              背景视频 · {activeResource.name}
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
            <Typography.Text type="secondary">关闭后返回资源列表</Typography.Text>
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
          <div className="amber-file-preview">
            <ResourceCover item={activeResource} />
            <div className="amber-file-meta">
              <span>{activeResource.fileFormat.toUpperCase()} · {activeResource.fileSizeMb} MB</span>
              {source ? <a href={source} target="_blank" rel="noopener noreferrer">打开原文件</a> : '暂无原文件，当前仅展示资源封面。'}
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
              当前显示示例角色，可拖动旋转、滚轮缩放。
              {source && <a href={source} target="_blank" rel="noopener noreferrer">打开模型原文件</a>}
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
