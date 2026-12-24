import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AppstoreAddOutlined,
  CalendarOutlined,
  DatabaseOutlined,
  MessageOutlined,
  RobotOutlined,
  TeamOutlined,
  AudioOutlined,
  BookOutlined,
  PictureOutlined,
  PlusCircleOutlined,
  SkinOutlined,
} from '@ant-design/icons';
import { Segmented, Select } from 'antd';
import type { EChartsOption } from 'echarts';
import { dashboardApi } from '@/api/dashboard';
import { digitalHumanApi } from '@/api/digitalHuman';
import { useAuth } from '@/contexts/AuthContext';
import { EChartBox } from '@/components/EChartBox';
import type { StorageUsageStats } from '@/types/dashboard';
import '@/styles/dashboard.css';

const numberFormat = new Intl.NumberFormat('zh-CN');
const chartPalette = ['#4967ef', '#8e72f6', '#ffb354', '#3bc6c1', '#91b3f8'];

const shortcuts = [
  { label: '创建数字人', path: 'digital-humans', Icon: PlusCircleOutlined },
  { label: '创建形象', path: 'avatars', Icon: SkinOutlined },
  { label: '创建背景', path: 'backgrounds', Icon: PictureOutlined },
  { label: '声音克隆', path: 'voices', Icon: AudioOutlined },
  { label: '新建知识库', path: 'knowledge/doc', Icon: BookOutlined },
  { label: '上传资源', path: 'resources/video', Icon: AppstoreAddOutlined },
];

function Metric({ title, value, icon, detail }: {
  title: string;
  value: number;
  icon: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <section className="dash-panel dash-metric">
      <div className="dash-metric-title">
        <span>{title}</span>
        <span className="dash-icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="dash-value">
        <strong>{numberFormat.format(value)}</strong>
        {detail}
      </div>
    </section>
  );
}

function StoragePanel({ usage }: { usage: StorageUsageStats }) {
  const { usedGb, totalGb, freeGb, breakdown } = usage;
  const percentage = (gb: number) => totalGb > 0 ? Math.min(100, Math.max(0, gb / totalGb * 100)) : 0;

  return (
    <>
      <div className="dash-capacity">
        <span><strong>{numberFormat.format(usedGb)} GB</strong> / {numberFormat.format(totalGb)} GB</span>
        <b>已用 {Math.round(percentage(usedGb))}%</b>
      </div>
      <div className="dash-storage-bar" aria-hidden="true">
        {breakdown.map((item, i) => (
          <i key={item.category} style={{ width: `${percentage(item.usedGb)}%`, background: chartPalette[i] }} />
        ))}
      </div>
      <div className="dash-storage-items">
        {[...breakdown, { category: '剩余空间', usedGb: freeGb }].map((item, i) => (
          <div key={item.category}>
            <i className="dash-dot" style={{ background: i < breakdown.length ? chartPalette[i] : undefined }} />
            <span>{item.category}</span>
            <b>{numberFormat.format(item.usedGb)} GB</b>
          </div>
        ))}
      </div>
    </>
  );
}

function Placeholder({ loading, error }: { loading?: boolean; error?: boolean }) {
  return (
    <div className="dash-empty" role="status">
      {loading ? '正在加载…' : error ? '暂时无法获取数据' : '暂无数据'}
    </div>
  );
}

/**
 * 对应技术方案 5.1（管理员数据概览）与 6.1（普通用户个人工作台首页）
 */
export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAdmin, user } = useAuth();
  const [trendRange, setTrendRange] = useState<'day' | 'month' | 'year'>('day');
  const [modelRange, setModelRange] = useState<'today' | '7d' | '30d'>('7d');
  const [selectedHumanId, setSelectedHumanId] = useState<string | undefined>(undefined);
  const [resourceSelection, setResourceSelection] = useState<Record<string, boolean>>({});

  const { data: digitalHumans = [] } = useQuery({
    queryKey: ['digitalHumans'],
    queryFn: digitalHumanApi.list,
  });

  const activeHumans = useMemo(() => digitalHumans.filter((d) => d.status === 'enabled'), [digitalHumans]);
  const effectiveHumanId = selectedHumanId ?? activeHumans[0]?.id;

  const { data: adminOverview, isLoading: adminLoading, isError: adminError } = useQuery({
    queryKey: ['adminOverview'],
    queryFn: dashboardApi.getAdminOverview,
    enabled: isAdmin,
  });
  const { data: userWorkbench, isLoading: userLoading, isError: userError } = useQuery({
    queryKey: ['userWorkbench'],
    queryFn: dashboardApi.getUserWorkbench,
    enabled: !isAdmin,
  });
  const { data: trendData = [], isLoading: trendLoading, isError: trendError } = useQuery({
    queryKey: ['usageTrend', trendRange, effectiveHumanId],
    queryFn: () => dashboardApi.getUsageTrend({ range: trendRange, digitalHumanId: effectiveHumanId }),
  });
  const { data: modelRuntime = [], isLoading: modelLoading, isError: modelError } = useQuery({
    queryKey: ['modelRuntime', modelRange],
    queryFn: () => dashboardApi.getModelRuntime(modelRange),
    enabled: isAdmin,
  });
  const { data: storageUsage, isLoading: storageLoading, isError: storageError } = useQuery({
    queryKey: ['storageUsage'],
    queryFn: dashboardApi.getStorageUsage,
    enabled: isAdmin,
  });

  const lineOption = useMemo<EChartsOption>(
    () => ({
      color: [chartPalette[0]],
      aria: { enabled: true },
      animationDuration: 360,
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'line', lineStyle: { color: '#91a7f8', type: 'dashed' } },
      },
      grid: { left: 8, right: 18, top: 20, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: trendData.map((d) => d.date),
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: '#647498', margin: 15, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitNumber: 4,
        splitLine: { lineStyle: { color: '#e4ebf7', type: 'dashed' } },
        axisLabel: { color: '#647498', margin: 14 },
      },
      series: [{
        name: '交互次数',
        type: 'line',
        smooth: 0.35,
        data: trendData.map((d) => d.interactions),
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: { width: 3, color: chartPalette[0] },
        itemStyle: { color: '#fff', borderColor: chartPalette[0], borderWidth: 2.5 },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: '#5977ff63' },
              { offset: 1, color: '#6985ff03' },
            ],
          },
        },
      }],
    }),
    [trendData],
  );

  const resources = useMemo(() => [
    { name: '视频资源', value: adminOverview?.videoResourceCount ?? 0 },
    { name: '文档资源', value: adminOverview?.docResourceCount ?? 0 },
    { name: '3D 模型', value: adminOverview?.model3dResourceCount ?? 0 },
  ], [adminOverview]);
  const visibleResources = resources.filter((item) => resourceSelection[item.name] !== false);
  const resourceCount = visibleResources.reduce((n, item) => n + item.value, 0);
  const pieOption = useMemo<EChartsOption>(
    () => ({
      color: chartPalette,
      aria: { enabled: true },
      legend: { show: false, selected: resourceSelection },
      animationDuration: 360,
      tooltip: { trigger: 'item', confine: true, formatter: '{b} · {c} 个 ({d}%)' },
      series: [{
        name: '资源类型分布',
        type: 'pie',
        radius: ['68%', '91%'],
        stillShowZeroSum: false,
        label: { show: false },
        itemStyle: { borderWidth: 3, borderColor: '#fff', borderRadius: 6 },
        data: resources,
      }],
    }),
    [resources, resourceSelection],
  );

  const overview = isAdmin ? adminOverview : userWorkbench;
  const today = new Date().toLocaleDateString('zh-CN', { dateStyle: 'full' });

  return (
    <div className="amber-dashboard">
      <header className="dash-heading">
        <h1>{isAdmin ? '系统数据概览' : '个人工作台'}</h1>
        <span><CalendarOutlined aria-hidden="true" />{today}</span>
      </header>

      {!isAdmin && (
        <section className="dash-banner">
          <h2>欢迎回来，{user?.username}</h2>
          <p>在这里管理你的数字人、知识库和展示资源。</p>
        </section>
      )}

      {overview ? (
        <div className="dash-metrics">
          <Metric
            title="累计交互次数"
            icon={<MessageOutlined />}
            value={overview.totalInteractions}
            detail={<span className="dash-today">今日 +{numberFormat.format(overview.todayNewInteractions)}</span>}
          />
          {isAdmin && adminOverview && (
            <>
              <Metric title="启用用户" icon={<TeamOutlined />} value={adminOverview.activeUserCount} />
              <Metric title="启用数字人" icon={<RobotOutlined />} value={adminOverview.activeDigitalHumanCount} />
              <Metric
                title="知识库总数"
                icon={<BookOutlined />}
                value={adminOverview.docKnowledgeBaseCount + adminOverview.qaKnowledgeBaseCount}
                detail={<span>文档 {adminOverview.docKnowledgeBaseCount} · 问答 {adminOverview.qaKnowledgeBaseCount}</span>}
              />
            </>
          )}
          {!isAdmin && userWorkbench && (
            <>
              <Metric title="我的数字人" icon={<RobotOutlined />} value={userWorkbench.myDigitalHumanCount} />
              <Metric
                title="我的形象 / 背景"
                icon={<PictureOutlined />}
                value={userWorkbench.myAvatarCount}
                detail={<span className="dash-pair">/ {userWorkbench.myBackgroundCount}</span>}
              />
              <Metric
                title="我的声音 / 知识库"
                icon={<AudioOutlined />}
                value={userWorkbench.myVoiceCount}
                detail={<span className="dash-pair">/ {userWorkbench.myKnowledgeBaseCount}</span>}
              />
            </>
          )}
        </div>
      ) : (
        <Placeholder loading={isAdmin ? adminLoading : userLoading} error={isAdmin ? adminError : userError} />
      )}

      <div className="dash-grid">
        <section className="dash-panel">
          <div className="dash-panel-head">
            <h2>数字人使用趋势</h2>
            <div className="dash-filters">
              <Select
                size="small"
                aria-label="统计数字人"
                placeholder="暂无启用数字人"
                value={effectiveHumanId}
                onChange={setSelectedHumanId}
                options={activeHumans.map((d) => ({ value: d.id, label: d.name }))}
              />
              <Segmented<'day' | 'month' | 'year'>
                size="small"
                value={trendRange}
                onChange={setTrendRange}
                options={[
                  { label: '按日', value: 'day' },
                  { label: '按月', value: 'month' },
                  { label: '按年', value: 'year' },
                ]}
              />
            </div>
          </div>
          {trendData.length ? (
            <>
              <div className="dash-series-label"><i />交互次数</div>
              <EChartBox option={lineOption} height="clamp(158px, 23vh, 280px)" />
            </>
          ) : <Placeholder loading={trendLoading} error={trendError} />}
        </section>

        {isAdmin ? (
          <section className="dash-panel">
            <div className="dash-panel-head"><h2>资源类型分布</h2></div>
            {adminOverview ? (
              <div className="dash-resources">
                <div className="dash-chart">
                  <EChartBox option={pieOption} height="100%" />
                  <div className="dash-total" aria-live="polite" aria-atomic="true">
                    <strong>{numberFormat.format(resourceCount)}</strong>
                    <span>{visibleResources.length === resources.length ? '资源总数' : '已选资源'}</span>
                  </div>
                </div>
                <div className="dash-legend" role="group" aria-label="选择要显示的资源类型">
                  {resources.map((item, i) => (
                    <button
                      key={item.name}
                      type="button"
                      aria-pressed={resourceSelection[item.name] !== false}
                      onClick={() => setResourceSelection((prev) => ({
                        ...prev,
                        [item.name]: prev[item.name] === false,
                      }))}
                    >
                      <i className="dash-dot" style={{ background: chartPalette[i] }} />
                      <span>{item.name}</span>
                      <b>{numberFormat.format(item.value)}</b>
                    </button>
                  ))}
                </div>
              </div>
            ) : <Placeholder loading={adminLoading} error={adminError} />}
          </section>
        ) : (
          <section className="dash-panel">
            <div className="dash-panel-head"><h2>快捷操作</h2></div>
            <div className="dash-links">
              {shortcuts.map(({ label, path, Icon }) => (
                <button key={path} type="button" onClick={() => navigate('/admin/' + path)}>
                  <Icon aria-hidden="true" />{label}
                </button>
              ))}
            </div>
          </section>
        )}

        {isAdmin && (
          <>
            <section className="dash-panel">
              <div className="dash-panel-head">
                <h2>模型运行状态</h2>
                <Segmented<'today' | '7d' | '30d'>
                  size="small"
                  value={modelRange}
                  onChange={setModelRange}
                  options={[
                    { label: '今日', value: 'today' },
                    { label: '近 7 天', value: '7d' },
                    { label: '近 30 天', value: '30d' },
                  ]}
                />
              </div>
              {modelRuntime.length ? (
                <div className="dash-table-scroll">
                  <table aria-label="模型运行状态">
                    <thead>
                      <tr>
                        <th>模型名称</th><th>类型</th><th>调用次数</th>
                        <th>成功率</th><th>Token 数</th><th>状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modelRuntime.map((item) => (
                        <tr key={item.id}>
                          <td>{item.name}</td>
                          <td><span className="dash-category" data-model={item.category}>{item.category}</span></td>
                          <td>{numberFormat.format(item.callCount)}</td>
                          <td>{item.successRate}%</td>
                          <td>{numberFormat.format(item.tokenCount)}</td>
                          <td>
                            <span className="dash-health" data-status={item.status}>
                              {item.status === 'normal' ? '正常' : '异常'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <Placeholder loading={modelLoading} error={modelError} />}
            </section>

            <section className="dash-panel">
              <div className="dash-panel-head">
                <h2>存储使用情况</h2>
                <DatabaseOutlined aria-hidden="true" />
              </div>
              {storageUsage ? (
                <StoragePanel usage={storageUsage} />
              ) : <Placeholder loading={storageLoading} error={storageError} />}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
