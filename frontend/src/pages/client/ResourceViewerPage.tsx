import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Space, Typography } from 'antd';
import { resourcesApi } from '@/api/resources';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { DigitalHumanSlot } from '@/components/client/DigitalHumanSlot';
import { SpringSegmented } from '@/components/motion/SpringSegmented';
import type { ResourceType } from '@/types/digitalHuman';

const VALID_TYPES: ResourceType[] = ['video', 'doc', 'model3d'];

export const ResourceViewerPage: React.FC = () => {
  const { type, id } = useParams<{ type: string; id: string }>();
  const { data: resources = [], isLoading } = useQuery({ queryKey: ['clientResources'], queryFn: () => resourcesApi.list() });
  const resourceType = VALID_TYPES.includes(type as ResourceType) ? type as ResourceType : 'video';
  const item = resources.find((r) => r.id === id) ?? resources.find((r) => r.resourceType === resourceType);

  const labels = { video: '视频查看', doc: '文档查看', model3d: '3D 模型查看' };
  const eyebrow = resourceType === 'model3d' ? 'CLIENT · C7 / 3D · PHASE 2' : `CLIENT · C7 / ${resourceType.toUpperCase()}`;

  return (
    <ClientPageShell
      eyebrow={eyebrow}
      title={item?.name ?? labels[resourceType]}
      subtitle="资源查看采用静态占位；真实视频、PDF、3D 模型由后端接入。右侧保留数字人讲解位。"
      state={<span className="hp-tag hp-tag--amber">请说【关闭】返回上一级</span>}
    >
      <div className="hp-note" style={{ marginBottom: 14 }}>
        当前查看形态：
        <SpringSegmented
          size="small"
          style={{ marginLeft: 10 }}
          ariaLabel="查看形态"
          options={['弹窗播放', '背景播放'].map((label) => ({ label, value: label }))}
          defaultValue="弹窗播放"
        />
      </div>

      <div className="hp-viewer-grid">
        <div>
          <Card className="hp-white-panel" style={{ marginBottom: 14 }}>
            {isLoading ? (
              <div style={{ minHeight: 280, display: 'grid', placeItems: 'center' }}>正在加载资源…</div>
            ) : resourceType === 'video' ? (
              <div className="hp-viewer-canvas hp-viewer-canvas--dark">
                <div>
                  <div style={{ fontSize: 54, marginBottom: 12 }}>▶</div>
                  <b>视频画面占位 · 16:9</b>
                  <p style={{ opacity: .82, marginTop: 8 }}>后端接入视频流后替换此处；暂停时数字人语音与口型同步暂停。</p>
                </div>
              </div>
            ) : resourceType === 'doc' ? (
              <div className="hp-doc-sheet">
                <div className="hp-eyebrow">琥珀展厅 · 文档资源</div>
                <h2>{item?.name ?? '展厅导览文档'}</h2>
                <p>文档资源支持上下滑动查看。数字人讲解采用文字驱动，讲解文字显示在数字人占位下方。</p>
                <div className="hp-doc-quote">若文档开启数字人讲解，则显示数字人并驱动说话；未开启时只显示文档内容。</div>
                <p>接入真实后端文件流后，可用 iframe / pdf.js 渲染 PDF 页面；本静态整合只保留阅读容器与讲解逻辑。</p>
              </div>
            ) : (
              <div className="hp-viewer-canvas">
                <div>
                  <div style={{ fontSize: 64, marginBottom: 12 }}>◈</div>
                  <b>3D 模型查看占位</b>
                  <p style={{ marginTop: 8 }}>支持拖拽旋转与滚轮缩放；真实 FBX / OBJ 模型由后端提供后接入 Loader。</p>
                </div>
              </div>
            )}
          </Card>

          <Card className="hp-white-panel">
            <Space wrap>
              <Button onClick={() => window.history.back()}>关闭资源</Button>
              <Link to="/client/resources"><Button>返回资源列表</Button></Link>
              <span className="hp-tag hp-tag--plain">{item?.createdAt ?? '—'}</span>
              {item?.digitalHumanExplain && <span className="hp-tag hp-tag--amber">文字驱动 · 含讲解</span>}
            </Space>
          </Card>
        </div>

        <div>
          <Card className="hp-white-panel" title="数字人讲解位" style={{ marginBottom: 14 }}>
            <DigitalHumanSlot compact minHeight={260} />
          </Card>
          <Card className="hp-white-panel" title="讲解文字">
            <Typography.Paragraph>{item?.explainContent ?? '当前资源未配置数字人讲解内容。'}</Typography.Paragraph>
            <div className="hp-note hp-note--blue">关闭资源会中断数字人当前回复，并回到上一级资源列表。</div>
          </Card>
        </div>
      </div>
    </ClientPageShell>
  );
};

export default ResourceViewerPage;
