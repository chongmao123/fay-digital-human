import React, { useState } from 'react';
import { RightOutlined, SendOutlined } from '@ant-design/icons';
import { Button, Empty, Input, Space } from 'antd';
import { AgentAvatar } from './ClientMedia';
import type { AgentItem } from '@/types/digitalHuman';

interface AgentShowcasePanelProps {
  agents: AgentItem[];
  onSpeakText: (text: string) => void;
  onStop: () => void;
}

/**
 * 对应技术方案 4.3.3 智能体（二期）：
 * 展示智能体列表，点击任意智能体后可打开进行对话
 */
export const AgentShowcasePanel: React.FC<AgentShowcasePanelProps> = ({ agents, onSpeakText, onStop }) => {
  const [selected, setSelected] = useState<AgentItem | null>(null);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [input, setInput] = useState('');

  const enabledAgents = agents.filter((a) => a.status === 'enabled');

  const openAgent = (agent: AgentItem) => {
    setSelected(agent);
    setMessages([{ role: 'assistant', content: agent.greeting }]);
    onSpeakText(agent.greeting);
  };

  const sendMessage = () => {
    const q = input.trim();
    if (!q || !selected) return;
    const reply = `【${selected.name}】已收到您关于“${q}”的咨询，正在结合 ${selected.trainingFilesCount} 份专属训练资料为您解答。`;
    setMessages((prev) => [...prev, { role: 'user', content: q }, { role: 'assistant', content: reply }]);
    setInput('');
    onSpeakText(reply);
  };

  if (selected) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
        <div className="amber-agent-title">
          <AgentAvatar agent={selected} />
          <strong>{selected.name}</strong>
          <Button size="small" onClick={() => { onStop(); setSelected(null); }}>
            返回列表
          </Button>
        </div>

        <div className="amber-feed" role="log" aria-label="智能体对话记录">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={m.role === 'user' ? 'amber-bubble amber-user' : 'amber-bubble'}
            >
              {m.content}
            </div>
          ))}
          <span ref={(end) => end?.scrollIntoView({ block: 'nearest' })} />
        </div>

        <Space.Compact block>
          <Input
            aria-label="向智能体提问"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPressEnter={sendMessage}
            placeholder={`向 ${selected.name} 提问...`}
          />
          <Button type="primary" icon={<SendOutlined />} onClick={sendMessage} disabled={!input.trim()}>
            发送
          </Button>
        </Space.Compact>
      </div>
    );
  }

  return (
    <div className="amber-tray">
      {enabledAgents.length === 0 ? (
        <Empty description={<span style={{ color: '#0A0C10' }}>暂无可用智能体</span>} />
      ) : (
        enabledAgents.map((agent) => (
          <button type="button" key={agent.id} data-owner={agent.ownerType} onClick={() => openAgent(agent)}>
            <AgentAvatar agent={agent} />
            <span>
              <strong>{agent.name}</strong>
              {agent.description}
              <small>训练资料 {agent.trainingFilesCount} 份</small>
            </span>
            <RightOutlined aria-hidden="true" />
          </button>
        ))
      )}
    </div>
  );
};
