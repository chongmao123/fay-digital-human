import React, { useState } from 'react';
import { RobotOutlined, SendOutlined } from '@ant-design/icons';
import { Button, Card, Empty, Input, Space, Tag, Typography } from 'antd';
import type { AgentItem } from '@/types/digitalHuman';

interface AgentShowcasePanelProps {
  agents: AgentItem[];
  onSpeakText: (text: string) => void;
}

/**
 * 对应技术方案 4.3.3 智能体（二期）：
 * 展示智能体列表，点击任意智能体后可打开进行对话
 */
export const AgentShowcasePanel: React.FC<AgentShowcasePanelProps> = ({ agents, onSpeakText }) => {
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <RobotOutlined style={{ color: '#38bdf8' }} />
            <Typography.Text strong style={{ color: '#f8fafc' }}>
              {selected.name}
            </Typography.Text>
          </Space>
          <Button size="small" onClick={() => setSelected(null)}>
            返回列表
          </Button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 310 }}>
          {messages.map((m, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                padding: '8px 12px',
                borderRadius: 10,
                background: m.role === 'user' ? '#2563eb' : 'rgba(30, 41, 59, 0.9)',
                color: '#f8fafc',
                fontSize: 13,
              }}
            >
              {m.content}
            </div>
          ))}
        </div>

        <Space.Compact>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPressEnter={sendMessage}
            placeholder={`向 ${selected.name} 提问...`}
          />
          <Button type="primary" icon={<SendOutlined />} onClick={sendMessage}>
            发送
          </Button>
        </Space.Compact>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', maxHeight: 380 }}>
      {enabledAgents.length === 0 ? (
        <Empty description={<span style={{ color: '#94a3b8' }}>暂无可用智能体</span>} />
      ) : (
        enabledAgents.map((agent) => (
          <Card
            key={agent.id}
            size="small"
            hoverable
            onClick={() => openAgent(agent)}
            style={{
              background: 'rgba(30, 41, 59, 0.85)',
              borderColor: 'rgba(148,163,184,0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, color: '#f8fafc' }}>{agent.name}</div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{agent.description}</div>
              </div>
              <Tag color="cyan">训练资料 {agent.trainingFilesCount} 份</Tag>
            </div>
          </Card>
        ))
      )}
    </div>
  );
};
