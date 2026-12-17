import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Empty, Input, Modal, Space, Typography } from 'antd';
import { agentsApi } from '@/api/agents';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import type { AgentItem } from '@/types/digitalHuman';

interface AgentChat {
  agent: AgentItem;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export const ClientAgentsPage: React.FC = () => {
  const { data: agents = [], isLoading } = useQuery({ queryKey: ['agents'], queryFn: agentsApi.list });
  const [chat, setChat] = useState<AgentChat | null>(null);
  const [input, setInput] = useState('');

  const openAgent = (agent: AgentItem) => {
    setChat({ agent, messages: [{ role: 'assistant', content: agent.greeting }] });
    setInput('');
  };

  const send = () => {
    const text = input.trim();
    if (!text || !chat) return;
    setChat({
      ...chat,
      messages: [
        ...chat.messages,
        { role: 'user', content: text },
        {
          role: 'assistant',
          content: `【${chat.agent.name}】已收到您关于“${text}”的咨询，正在结合 ${chat.agent.trainingFilesCount} 份训练资料为您解答。`,
        },
      ],
    });
    setInput('');
  };

  const enabledAgents = agents.filter((agent) => agent.status === 'enabled');

  return (
    <ClientPageShell
      eyebrow="CLIENT · C8 / AGENTS · PHASE 2"
      title="智能体"
      subtitle="按场景定制的智能体。点击卡片打开对话；本期为二期占位，对话回复使用本地 mock。"
      state={<span className="hp-tag hp-tag--violet">二期功能</span>}
    >
      {isLoading ? (
        <Card className="hp-white-panel">正在加载智能体…</Card>
      ) : enabledAgents.length === 0 ? (
        <Card className="hp-white-panel"><Empty description="暂无可用智能体" /></Card>
      ) : (
        <div className="hp-agent-grid">
          {enabledAgents.map((agent) => (
            <Card key={agent.id} className="hp-res-card" hoverable onClick={() => openAgent(agent)}>
              <div className="hp-row" style={{ alignItems: 'flex-start' }}>
                <span className="hp-tag hp-tag--amber">智能体</span>
                <span className="hp-tag hp-tag--plain">训练资料 {agent.trainingFilesCount} 份</span>
              </div>
              <Typography.Title level={5} style={{ margin: '12px 0 6px', color: 'var(--hp-ink)' }}>{agent.name}</Typography.Title>
              <Typography.Paragraph style={{ fontSize: 13, minHeight: 44 }}>{agent.description}</Typography.Paragraph>
              <div className="hp-note hp-note--blue">{agent.greeting}</div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(chat)}
        onCancel={() => setChat(null)}
        footer={null}
        title={chat?.agent.name ?? '智能体对话'}
        width={680}
      >
        {chat && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="hp-white-panel" style={{ minHeight: 220, maxHeight: 360, overflowY: 'auto', display: 'grid', alignContent: 'start', gap: 10 }}>
              {chat.messages.map((msg, index) => (
                <div
                  key={`${index}-${msg.role}`}
                  className="hp-note"
                  style={{
                    justifySelf: msg.role === 'user' ? 'end' : 'start',
                    maxWidth: '84%',
                    background: msg.role === 'user' ? '#111418' : 'var(--hp-surface-3)',
                    color: msg.role === 'user' ? '#fff' : 'var(--hp-ink)',
                  }}
                >
                  {msg.content}
                </div>
              ))}
            </div>
            <Space.Compact style={{ width: '100%' }}>
              <Input value={input} onChange={(e) => setInput(e.target.value)} onPressEnter={send} placeholder="输入问题，回车发送" />
              <Button type="primary" onClick={send}>发送</Button>
            </Space.Compact>
          </div>
        )}
      </Modal>
    </ClientPageShell>
  );
};

export default ClientAgentsPage;
