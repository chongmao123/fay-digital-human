import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Empty, Skeleton } from 'antd';
import {
  ArrowRightOutlined, CodepenOutlined, FileTextOutlined, PlayCircleOutlined, SearchOutlined,
  SortAscendingOutlined, SortDescendingOutlined, SoundOutlined,
} from '@ant-design/icons';
import { resourcesApi } from '@/api/resources';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { ResourceCover } from '@/components/client/ClientMedia';
import type { ResourceType } from '@/types/digitalHuman';

type Filter = 'all' | ResourceType;

const RESOURCE_TYPES = {
  video: { label: '视频', icon: PlayCircleOutlined },
  doc: { label: '文档', icon: FileTextOutlined },
  model3d: { label: '3D 模型', icon: CodepenOutlined },
};
const FILTERS: Filter[] = ['all', 'video', 'doc', 'model3d'];

export const ClientResourcesPage: React.FC = () => {
  const [filter, setFilter] = useState<Filter>('all');
  const [asc, setAsc] = useState(true);
  const [search, setSearch] = useState('');
  const { data: resources = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['clientResources'], queryFn: () => resourcesApi.list(),
  });

  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    return resources
      .filter((item) => item.status === 'enabled' && (filter === 'all' || item.resourceType === filter))
      .filter((item) => !term || [item.name, ...item.keywords].some((word) => word.toLowerCase().includes(term)))
      .sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return asc ? diff : -diff;
      });
  }, [resources, filter, asc, search]);

  return (
    <ClientPageShell
      title="资源库"
      subtitle="浏览视频、文档和 3D 模型，查看数字人讲解。"
      actions={
        <label className="ap-search">
          <SearchOutlined />
          <input type="search" aria-label="搜索资源" placeholder="搜索资源名称或关键词"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      }
    >
      <div className="ap-toolbar">
        <div className="ap-filters" role="group" aria-label="资源类型">
          {FILTERS.map((key) => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {key === 'all' ? '全部' : RESOURCE_TYPES[key].label}
            </button>
          ))}
        </div>
        <span role="status">{isLoading || isError ? '' : `共 ${items.length} 项`}</span>
        <button type="button" className="ap-sort" onClick={() => setAsc((v) => !v)}>
          {asc ? <SortAscendingOutlined /> : <SortDescendingOutlined />}
          上传日期{asc ? '升序' : '降序'}
        </button>
      </div>

      {isLoading ? (
        <div className="ap-library" role="status" aria-label="正在加载资源">
          {[1, 2, 3].map((key) => <div key={key} className="ap-panel ap-placeholder"><Skeleton active paragraph={{ rows: 5 }} /></div>)}
        </div>
      ) : isError ? (
        <div className="ap-empty" role="alert">资源加载失败<button className="ap-button" onClick={() => refetch()}>重新加载</button></div>
      ) : !items.length ? (
        <div className="ap-empty"><Empty description={search.trim() ? '没有匹配的资源，换个关键词试试' : '暂无该类型资源'} />
          {(filter !== 'all' || search) && <button type="button" className="ap-button ap-secondary" onClick={() => {
            setFilter('all');
            setSearch('');
          }}>清除筛选</button>}
        </div>
      ) : (
        <div className="ap-library">
          {items.map((item) => {
            const { label, icon: Icon } = RESOURCE_TYPES[item.resourceType];
            return (
              <Link key={item.id} to={`/client/resources/${item.resourceType}/${item.id}`} className="ap-resource ap-panel">
                <ResourceCover item={item}>
                  <span><Icon />{label}</span>
                  {item.explainContent && <small className="ap-cover-caption">{item.explainContent}</small>}
                </ResourceCover>
                <div className="ap-resource-body">
                  <h2>{item.name}</h2>
                  <p>{item.keywords.slice(0, 3).join(' · ') || '暂无关键词'}</p>
                  <div className="ap-meta">
                    {item.fileFormat.toUpperCase()} · {item.fileSizeMb} MB
                    {item.digitalHumanExplain && <span><SoundOutlined />含讲解</span>}
                    <ArrowRightOutlined aria-hidden="true" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </ClientPageShell>
  );
};

export default ClientResourcesPage;
