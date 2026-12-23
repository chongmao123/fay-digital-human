import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AppstoreAddOutlined,
  AudioOutlined,
  BookOutlined,
  PictureOutlined,
  PlusCircleOutlined,
  SkinOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Progress, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { SpringSegmented } from '@/components/motion/SpringSegmented';
import type { EChartsOption } from 'echarts';
import { dashboardApi } from '@/api/dashboard';
import { digitalHumanApi } from '@/api/digitalHuman';
import { useAuth } from '@/contexts/AuthContext';
import { EChartBox } from '@/components/EChartBox';

/**
 * 对应技术方案 5.1（管理员数据概览）与 6.1（普通用户个人工作台首页）
 */
export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [trendRange, setTrendRange] = useState<'day' | 'month' | 'year'>('day');
  const [modelRange, setModelRange] = useState<'today' | '7d' | '30d'>('7d');
  const [selectedHumanId, setSelectedHumanId] = useState<string | undefined>(undefined);

  const { data: digitalHumans = [] } = useQuery({
    queryKey: ['digitalHumans'],
    queryFn: digitalHumanApi.list,
  });

  const activeHumans = useMemo(() => digitalHumans.filter((d) => d.status === 'enabled'), [digitalHumans]);
  const effectiveHumanId = selectedHumanId ?? activeHumans[0]?.id;

  const { data: adminOverview } = useQuery({
    queryKey: ['adminOverview'],
    queryFn: dashboardApi.getAdminOverview,
    enabled: isAdmin,
  });
  const { data: userWorkbench } = useQuery({
    queryKey: ['userWorkbench'],
    queryFn: dashboardApi.getUserWorkbench,
    enabled: !isAdmin,
  });
  const { data: trendData = [] } = useQuery({
    queryKey: ['usageTrend', trendRange, effectiveHumanId],
    queryFn: () => dashboardApi.getUsageTrend({ range: trendRange, digitalHumanId: effectiveHumanId }),
  });
  const { data: modelRuntime = [] } = useQuery({
    queryKey: ['modelRuntime', modelRange],
    queryFn: () => dashboardApi.getModelRuntime(modelRange),
    enabled: isAdmin,
  });
  const { data: storageUsage } = useQuery({
    queryKey: ['storageUsage'],
    queryFn: dashboardApi.getStorageUsage,
    enabled: isAdmin,
  });

  const lineOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 24, bottom: 28 },
      xAxis: { type: 'category', data: trendData.map((d) => d.date) },
      yAxis: { type: 'value' },
      series: [
        {
          name: '交互次数',
          type: 'line',
          smooth: true,
          data: trendData.map((d) => d.interactions),
          areaStyle: { opacity: 0.16 },
        },
      ],
    }),
    [trendData],
  );

  const pieOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          name: '资源类型分布',
          type: 'pie',
          radius: ['42%', '70%'],
          data: [
            { value: adminOverview?.videoResourceCount ?? 0, name: '视频资源' },
            { value: adminOverview?.docResourceCount ?? 0, name: '文档资源' },
            { value: adminOverview?.model3dResourceCount ?? 0, name: '3D模型资源' },
          ],
        },
      ],
    }),
    [adminOverview],
  );

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={4} style={{ margin: 0 }}>
        {isAdmin ? '系统数据概览' : '个人工作台首页'}
      </Typography.Title>

      {/* 核心数据卡片 */}
      {isAdmin && adminOverview ? (
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic title="启用用户总数" value={adminOverview.activeUserCount} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic title="启用数字人总数" value={adminOverview.activeDigitalHumanCount} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="知识库总数 (文档 / 问答)"
                value={adminOverview.docKnowledgeBaseCount + adminOverview.qaKnowledgeBaseCount}
                suffix={
                  <span style={{ fontSize: 13, color: '#64748b' }}>
                    ({adminOverview.docKnowledgeBaseCount}/{adminOverview.qaKnowledgeBaseCount})
                  </span>
                }
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card>
              <Statistic
                title="交互总次数"
                value={adminOverview.totalInteractions}
                suffix={
                  <Tag color="green" style={{ marginLeft: 8 }}>
                    今日 +{adminOverview.todayNewInteractions}
                  </Tag>
                }
              />
            </Card>
          </Col>
        </Row>
      ) : (
        userWorkbench && (
          <>
            <Row gutter={[16, 16]}>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="我的数字人" value={userWorkbench.myDigitalHumanCount} />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="我的形象 / 背景" value={`${userWorkbench.myAvatarCount} / ${userWorkbench.myBackgroundCount}`} />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic title="我的声音 / 知识库" value={`${userWorkbench.myVoiceCount} / ${userWorkbench.myKnowledgeBaseCount}`} />
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <Card>
                  <Statistic
                    title="累计交互次数"
                    value={userWorkbench.totalInteractions}
                    suffix={<Tag color="blue">今日 +{userWorkbench.todayNewInteractions}</Tag>}
                  />
                </Card>
              </Col>
            </Row>

            {/* 6.1 快捷操作入口 */}
            <Card title="快捷操作入口" size="small">
              <Space wrap size="middle">
                <Button type="primary" icon={<PlusCircleOutlined />} onClick={() => navigate('/admin/digital-humans')}>
                  创建数字人
                </Button>
                <Button icon={<SkinOutlined />} onClick={() => navigate('/admin/avatars')}>
                  创建形象
                </Button>
                <Button icon={<PictureOutlined />} onClick={() => navigate('/admin/backgrounds')}>
                  创建背景
                </Button>
                <Button icon={<AudioOutlined />} onClick={() => navigate('/admin/voices')}>
                  声音克隆
                </Button>
                <Button icon={<BookOutlined />} onClick={() => navigate('/admin/knowledge/doc')}>
                  新建知识库
                </Button>
                <Button icon={<AppstoreAddOutlined />} onClick={() => navigate('/admin/resources/video')}>
                  上传资源
                </Button>
              </Space>
            </Card>
          </>
        )
      )}

      {/* 可视化图表 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={isAdmin ? 15 : 24}>
          <Card
            title="数字人使用趋势"
            extra={
              <Space wrap>
                <Select
                  size="small"
                  style={{ width: 160 }}
                  value={effectiveHumanId}
                  onChange={setSelectedHumanId}
                  options={activeHumans.map((d) => ({ value: d.id, label: d.name }))}
                />
                <SpringSegmented<'day' | 'month' | 'year'>
                  size="small"
                  value={trendRange}
                  onChange={setTrendRange}
                  ariaLabel="趋势时间范围"
                  options={[
                    { label: '按日', value: 'day' },
                    { label: '按月', value: 'month' },
                    { label: '按年', value: 'year' },
                  ]}
                />
              </Space>
            }
          >
            <EChartBox option={lineOption} height={280} />
          </Card>
        </Col>

        {isAdmin && (
          <Col xs={24} lg={9}>
            <Card title="资源类型分布（二期）">
              <EChartBox option={pieOption} height={280} />
            </Card>
          </Col>
        )}
      </Row>

      {/* 管理员系统状态监测：模型运行状态 + 存储使用状态 */}
      {isAdmin && (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Card
              title="模型运行状态（ASR / LLM / TTS）"
              extra={
                <SpringSegmented<'today' | '7d' | '30d'>
                  size="small"
                  value={modelRange}
                  onChange={setModelRange}
                  ariaLabel="模型运行时间范围"
                  options={[
                    { label: '今日', value: 'today' },
                    { label: '近7天', value: '7d' },
                    { label: '近30天', value: '30d' },
                  ]}
                />
              }
            >
              <Table
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={modelRuntime}
                columns={[
                  { title: '模型名称', dataIndex: 'name' },
                  { title: '类型', dataIndex: 'category', render: (v) => <Tag>{v}</Tag> },
                  { title: '调用次数', dataIndex: 'callCount' },
                  { title: '成功率', dataIndex: 'successRate', render: (v) => `${v}%` },
                  { title: 'Token数', dataIndex: 'tokenCount', render: (v: number) => v.toLocaleString() },
                  {
                    title: '状态',
                    dataIndex: 'status',
                    render: (v) => (
                      <Tag color={v === 'normal' ? 'success' : 'error'}>{v === 'normal' ? '正常' : '异常'}</Tag>
                    ),
                  },
                ]}
              />
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <Card title="存储使用状态">
              {storageUsage && (
                <Space direction="vertical" style={{ width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>总容量：{storageUsage.totalGb} GB</span>
                    <span>
                      已用：{storageUsage.usedGb} GB / 剩余：{storageUsage.freeGb} GB
                    </span>
                  </div>
                  <Progress
                    percent={Math.round((storageUsage.usedGb / storageUsage.totalGb) * 100)}
                    status="active"
                  />
                  {storageUsage.breakdown.map((item) => (
                    <div
                      key={item.category}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}
                    >
                      <span>{item.category}</span>
                      <span>{item.usedGb} GB</span>
                    </div>
                  ))}
                </Space>
              )}
            </Card>
          </Col>
        </Row>
      )}
    </Space>
  );
};
