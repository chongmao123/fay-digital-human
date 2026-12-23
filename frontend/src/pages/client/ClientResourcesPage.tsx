import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Empty, Space, Typography } from 'antd';
import { resourcesApi } from '@/api/resources';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { SpringSegmented } from '@/components/motion/SpringSegmented';
import type { ResourceType } from '@/types/digitalHuman';

type Filter = 'all' | ResourceType;

const TYPE_LABEL: Record<Exclude<Filter, 'all'>, string> = {
  video: '视频',
  doc: '文档',
  model3d: '3D',
};

export const ClientResourcesPage: React.FC = () => {
  const [filter, setFilter] = useState<Filter>('all');
  const [asc, setAsc] = useState(true);
  const { data: resources = [], isLoading } = useQuery({ queryKey: ['clientResources'], queryFn: () => resourcesApi.list() });

  const items = useMemo(() => {
    return resources
      .filter((item) => item.status === 'enabled' && (filter === 'all' || item.resourceType === filter))
      .sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return asc ? diff : -diff;
      });
  }, [resources, filter, asc]);

  return (
    <ClientPageShell
      eyebrow="CLIENT · C6 / RESOURCES"
      title="资源展示"
      subtitle="按视频、文档、3D 三类浏览资源。进入本模块后数字人对话强制结束；点击资源进入查看页。"
      state={<span className="hp-tag">演示数据 {items.length} 条</span>}
    >
      <div className="hp-note hp-note--amber" style={{ marginBottom: 14 }}>
        资源查看页支持「请说【关闭】返回上一级」。3D 资源属于二期范围，这里先保留入口与占位。
      </div>

      <div className="hp-row" style={{ marginBottom: 14 }}>
        <SpringSegmented<Filter>
          value={filter}
          onChange={setFilter}
          ariaLabel="资源类型筛选"
          options={[
            { label: '全部', value: 'all' },
            { label: '视频', value: 'video' },
            { label: '文档', value: 'doc' },
            { label: '3D', value: 'model3d' },
          ]}
        />
        <Button onClick={() => setAsc((v) => !v)}>上传日期 {asc ? '升序 ↑' : '降序 ↓'}</Button>
      </div>

      {isLoading ? (
        <Card className="hp-white-panel">正在加载资源…</Card>
      ) : items.length === 0 ? (
        <Card className="hp-white-panel"><Empty description="暂无该类型资源" /></Card>
      ) : (
        <div className="hp-res-grid">
          {items.map((item) => (
            <Link key={item.id} to={`/client/resources/${item.resourceType}/${item.id}`} style={{ textDecoration: 'none' }}>
              <Card className="hp-res-card" hoverable>
                <div className="hp-res-cover" style={{ fontSize: 36 }}>
                  {item.resourceType === 'video' ? '▶' : item.resourceType === 'doc' ? '▤' : '◈'}
                </div>
                <div style={{ padding: '12px 14px 14px' }}>
                  <Typography.Title level={5} style={{ margin: 0, color: 'var(--hp-ink)' }}>{item.name}</Typography.Title>
                  <Typography.Paragraph style={{ marginTop: 6, marginBottom: 8, fontSize: 13 }}>
                    {item.keywords.slice(0, 3).join(' · ') || '暂无关键词'}
                  </Typography.Paragraph>
                  <Space wrap size={[6, 6]}>
                    <span className="hp-tag hp-tag--blue">{TYPE_LABEL[item.resourceType as Exclude<Filter, 'all'>]}</span>
                    <span className="hp-tag hp-tag--plain">{item.fileFormat.toUpperCase()} · {item.fileSizeMb}MB</span>
                    {item.digitalHumanExplain && <span className="hp-tag hp-tag--amber">含讲解</span>}
                  </Space>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </ClientPageShell>
  );
};

export default ClientResourcesPage;
