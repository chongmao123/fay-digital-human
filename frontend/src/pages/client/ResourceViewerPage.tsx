import React, { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Empty, Modal, Spin } from 'antd';
import {
  ArrowLeftOutlined, CloseOutlined, ExportOutlined, ExpandOutlined, FileOutlined, SoundOutlined,
} from '@ant-design/icons';
import { resourcesApi } from '@/api/resources';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { ResourceCover } from '@/components/client/ClientMedia';
import { getResourceSource } from '@/components/client/resourceSource';
import { DigitalHumanSlot } from '@/components/client/DigitalHumanSlot';
import type { ResourceItem, ResourceType } from '@/types/digitalHuman';
import videoCover from '@/assets/cover-video.webp';

const VALID_TYPES: ResourceType[] = ['video', 'doc', 'model3d'];
const LABELS = { video: '视频', doc: '文档', model3d: '3D 模型' };

const Viewer: React.FC<{ item: ResourceItem }> = ({ item }) => {
  const [popup, setPopup] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const position = useRef(0);
  const source = getResourceSource(item.fileUrl);
  const canPlay = item.resourceType === 'video' && source && !unavailable;
  const player = canPlay && (
    <video className="ap-video" controls preload="none" playsInline aria-label={item.name}
      src={source} poster={item.previewUrl || videoCover} onError={() => setUnavailable(true)}
      onTimeUpdate={({ currentTarget }) => { position.current = currentTarget.currentTime; }}
      onLoadedMetadata={({ currentTarget }) => {
        if (position.current > 0 && position.current < currentTarget.duration) {
          currentTarget.currentTime = position.current;
        }
      }} />
  );
  return (
    <div className="ap-viewer">
      <section className="ap-panel ap-file" aria-label="资源预览">
        {canPlay && !popup ? player : <ResourceCover item={item} />}
        <div className="ap-file-info">
          <p><FileOutlined />{item.fileFormat.toUpperCase()} · {item.fileSizeMb} MB</p>
          <time>{item.createdAt}</time>
        </div>
        <div className="ap-file-actions">
          {canPlay ? (
            <button type="button" className="ap-button" onClick={() => setPopup(true)}><ExpandOutlined />弹窗播放</button>
          ) : unavailable ? (
            <span role="alert">视频暂时无法播放，请稍后重试。</span>
          ) : source ? (
            <a className="ap-button" href={source} target="_blank" rel="noopener noreferrer"><ExportOutlined />打开原文件</a>
          ) : (
            <span>暂无原文件，当前仅展示资源封面。</span>
          )}
          <button type="button" className="ap-button ap-secondary" onClick={() => window.history.back()}>
            <CloseOutlined />关闭资源
          </button>
        </div>
        <Modal open={popup} centered width={960} title={item.name} footer={null} onCancel={() => setPopup(false)}>
          {popup && (player || <p role="alert">视频暂时无法播放，请稍后重试。</p>)}
        </Modal>
      </section>
      <aside className="ap-panel ap-aside">
        <DigitalHumanSlot compact title={item.digitalHumanExplain ? '数字人讲解' : '资源简介'} minHeight={240} />
        <div>
          <h2><SoundOutlined />讲解文字</h2>
          <p>{item.explainContent || '当前资源未配置数字人讲解内容。'}</p>
          <div className="ap-tags">{item.keywords.map((word, i) => <span key={i}>{word}</span>)}</div>
        </div>
      </aside>
    </div>
  );
};

export const ResourceViewerPage: React.FC = () => {
  const { type, id } = useParams<{ type: string; id: string }>();
  const { data: resources = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['clientResources'], queryFn: () => resourcesApi.list(),
  });
  const resourceType = VALID_TYPES.includes(type as ResourceType) ? type as ResourceType : 'video';
  const item = resources.find((r) => r.id === id && r.resourceType === type && r.status === 'enabled');

  return (
    <ClientPageShell
      eyebrow={`资源库 / ${LABELS[resourceType]}`}
      title={item?.name ?? LABELS[resourceType]}
      actions={<Link className="ap-button ap-secondary" to="/client/resources"><ArrowLeftOutlined />返回资源库</Link>}
    >
      {isLoading ? (
        <div className="ap-empty" role="status"><Spin />正在加载资源…</div>
      ) : isError ? (
        <div className="ap-empty" role="alert">资源加载失败<button className="ap-button" onClick={() => refetch()}>重新加载</button></div>
      ) : item ? (
        <Viewer item={item} key={item.id} />
      ) : (
        <div className="ap-empty"><Empty description="没有找到该资源" /></div>
      )}
    </ClientPageShell>
  );
};

export default ResourceViewerPage;
