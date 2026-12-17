import React from 'react';
import { Card, Typography } from 'antd';
import { ClientPageShell } from '@/components/client/ClientPageShell';

const SECTIONS = [
  {
    title: '固定提示',
    items: ['加载页：欢迎使用『琥珀AI数字人』，正在加载中…', '对话 · 聆听：请说出您的问题，我会尽力为您解答'],
  },
  {
    title: '操作提示（示例值，运行时由后台配置）',
    items: [
      '待机：说『你好小珀』唤醒',
      '打招呼：您好，请问有什么可以帮到您。',
      '聆听：说『停止回复』返回待机模式',
      '思考：请稍等，我想一下…',
      '思考 / 回复：说『停止回复』打断',
    ],
  },
  {
    title: '错误提示（显示在聊天记录里）',
    items: ['400 请求格式错误', '401 未授权', '403 拒绝访问', '404 接口不存在', '500 服务器内部错误', '-1 服务器超时或未响应', '其他 未知错误'],
  },
  {
    title: '会话与超时',
    items: [
      '聆听 30s 超时回待机，聊天窗不关闭，只能靠唤醒词再唤醒。',
      '思考 60s 超时后系统强制中断并返回聆听。',
      '待机 3 分钟无唤醒结束会话、清除上下文并保留记录。',
      '后端会话最长 12 小时；只保留最近 100 条记录；上下文最多 3 轮。',
      '语音停顿超过 1 秒自动发送；满 1 分钟自动发送；回答 ≤ 200 字。',
      'TTS 按句号、逗号、顿号分段；云端并发 ≤ 20。',
    ],
  },
  {
    title: '关联资源',
    items: [
      '单个资源：为您找到以下资源，请说【打开文件】前往查看',
      '多个资源：为您找到以下资源，请说【打开第几个文件】或【打开“文件名称”】前往查看',
      '打开后：请说【关闭】返回上一级',
      '回复期间打开资源会中断回复；收起菜单不影响对话状态。',
    ],
  },
  {
    title: '讲解模式与语音指令',
    items: [
      '只能在聆听态用触发词完全匹配进入；包含触发词不算。',
      '触发词与唤醒词重复 / 相近时优先执行唤醒。',
      '随时用关闭词结束讲解，返回聆听态。',
      '语音指令：打开“模块名称” / 打开“文件名称” / 关闭 / 音量调到“0–100 整数”。',
    ],
  },
];

export const ClientRulesPage: React.FC = () => (
  <ClientPageShell
    eyebrow="CLIENT · RULES / REFERENCE"
    title="方案规则与提示语"
    subtitle="这里集中回显《技术方案》的规则与提示。真实计时、打断、TTS、唇形由后端和框架状态机负责，本页只做验收对照。"
    state={<span className="hp-tag hp-tag--blue">静态对照</span>}
  >
    <div className="hp-grid hp-grid--2">
      {SECTIONS.map((section) => (
        <Card key={section.title} className="hp-white-panel" title={section.title}>
          <div style={{ display: 'grid', gap: 8 }}>
            {section.items.map((item) => (
              <div key={item} className="hp-note">{item}</div>
            ))}
          </div>
        </Card>
      ))}
    </div>
    <Card className="hp-white-panel" style={{ marginTop: 14 }}>
      <Typography.Text>规则来源：《琥珀AI数字人（3D数字人）-技术方案》第四章、表 4、表 5、表 6。</Typography.Text>
    </Card>
  </ClientPageShell>
);

export default ClientRulesPage;
