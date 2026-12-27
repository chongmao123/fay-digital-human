import React, { useState } from 'react';
import { RobotOutlined } from '@ant-design/icons';
import { Button, Card, Empty, Space, Tag, Typography } from 'antd';
import type { AgentItem } from '@/types/digitalHuman';
import { ChatComposer } from './ChatComposer';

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
            <RobotOutlined style={{ color: '#2246D8' }} />
            <Typography.Text strong style={{ color: '#0A0C10' }}>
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
                padding: '9px 13px',
                borderRadius: 12,
                background: m.role === 'user' ? '#2246D8' : '#EBEFF5',
                color: m.role === 'user' ? '#FFFFFF' : '#0A0C10',
                fontSize: 13,
                lineHeight: 1.55,
              }}
            >
              {m.content}
            </div>
          ))}
        </div>

        <ChatComposer
          value={input}
          onChange={setInput}
          onSend={sendMessage}
          placeholder={`向 ${selected.name} 提问...`}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', maxHeight: 380 }}>
      {enabledAgents.length === 0 ? (
        <Empty description={<span style={{ color: '#0A0C10' }}>暂无可用智能体</span>} />
      ) : (
        enabledAgents.map((agent) => (
          <Card
            key={agent.id}
            size="small"
            hoverable
            onClick={() => openAgent(agent)}
            style={{
              background: '#F6F8FB',
              borderColor: '#E2E7EE',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, color: '#0A0C10' }}>{agent.name}</div>
                <div style={{ fontSize: 12, color: '#0A0C10', marginTop: 4 }}>{agent.description}</div>
              </div>
              <Tag color="cyan">训练资料 {agent.trainingFilesCount} 份</Tag>
            </div>
          </Card>
        ))
      )}
    </div>
  );
};
