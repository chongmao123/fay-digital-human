import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Empty, Input, Modal, Skeleton } from 'antd';
import { ArrowRightOutlined, BookOutlined, MessageOutlined, SendOutlined } from '@ant-design/icons';
import { agentsApi } from '@/api/agents';
import { ClientPageShell } from '@/components/client/ClientPageShell';
import { AgentAvatar } from '@/components/client/ClientMedia';
import type { AgentItem } from '@/types/digitalHuman';

interface AgentChat {
  agent: AgentItem;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export const ClientAgentsPage: React.FC = () => {
  const { data: agents = [], isLoading, isError, refetch } = useQuery({ queryKey: ['agents'], queryFn: agentsApi.list });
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
      title="智能体"
      subtitle="选择一位智能体，体验不同场景下的模拟对话。"
    >
      {isLoading ? (
        <div className="ap-agents" role="status" aria-label="正在加载智能体">
          {[1, 2].map((key) => <div key={key} className="ap-panel ap-placeholder"><Skeleton active avatar paragraph={{ rows: 4 }} /></div>)}
        </div>
      ) : isError ? (
        <div className="ap-empty" role="alert">智能体加载失败<button className="ap-button" onClick={() => refetch()}>重新加载</button></div>
      ) : !enabledAgents.length ? (
        <div className="ap-empty"><Empty description="暂无可用智能体" /></div>
      ) : (
        <div className="ap-agents">
          {enabledAgents.map((agent) => (
            <button key={agent.id} type="button" className="ap-agent ap-panel" data-owner={agent.ownerType}
              onClick={() => openAgent(agent)} aria-label={`与${agent.name}开始对话`}>
              <span className="ap-agent-heading">
                <AgentAvatar agent={agent} />
                <span><strong>{agent.name}<small>{agent.ownerType === 'system' ? '公共' : '我的'}</small></strong>{agent.description}</span>
              </span>
              <span className="ap-greeting"><MessageOutlined />{agent.greeting}</span>
              <span className="ap-agent-footer">
                <BookOutlined />训练资料 {agent.trainingFilesCount} 份
                <strong>模拟对话 <ArrowRightOutlined /></strong>
              </span>
            </button>
          ))}
        </div>
      )}

      <Modal open={Boolean(chat)} onCancel={() => setChat(null)} footer={null}
        title={chat?.agent.name ?? '智能体对话'} width={620} centered>
        {chat && (
          <div className="ap-chat">
            <div className="ap-thread" role="log" aria-label="模拟对话记录">
              {chat.messages.map((msg, index) => (
                <p key={`${index}-${msg.role}`} data-role={msg.role}>{msg.content}</p>
              ))}
              <span ref={(end) => end?.scrollIntoView({ block: 'nearest' })} />
            </div>
            <div className="ap-chat-input">
              <Input value={input} onChange={(e) => setInput(e.target.value)} onPressEnter={send}
                aria-label="向智能体提问" placeholder="输入问题，回车发送" />
              <button type="button" className="ap-button" onClick={send} disabled={!input.trim()}>
                <SendOutlined />发送
              </button>
            </div>
          </div>
        )}
      </Modal>
    </ClientPageShell>
  );
};

export default ClientAgentsPage;
