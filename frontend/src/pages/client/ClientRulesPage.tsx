import React, { useState } from 'react';
import {
  AudioOutlined, BulbOutlined, ClockCircleOutlined, FolderOpenOutlined, FullscreenOutlined, SendOutlined, StopOutlined,
  InfoCircleOutlined, MessageOutlined, RightOutlined, SoundOutlined,
} from '@ant-design/icons';
import { ClientPageShell } from '@/components/client/ClientPageShell';

const SECTIONS = [
  {
    title: '唤醒与对话',
    icon: AudioOutlined,
    hint: '以下以小珀为例。切换数字人后，请使用对话面板显示的唤醒词和指令。',
    items: [
      ['唤醒数字人', '点击“唤醒对话”，或点击麦克风说“你好小珀”。也可以在输入框直接输入唤醒词。'],
      ['打招呼', '数字人会用问候语回应，例如“您好，请问有什么可以帮到您。”'],
      ['聆听', '在聆听状态下说出或输入问题。说“停止回复”可以返回待机。'],
      ['语音输入', '每次点击麦克风识别一句，识别完成后自动发送。再次点击可以取消。浏览器不支持或未授权时，可直接输入文字。'],
      ['打断', '思考或播报时说“停止回复”，也可以点击“打断”。直接发送新问题会取消上一轮回复。'],
      ['查看回答', '回答下方可复制或重新朗读。提问失败时可点“重试”。点击清空图标并确认后会清除本轮记录和上下文。'],
    ],
  },
  {
    title: '讲解与语音指令',
    icon: SoundOutlined,
    hint: '唤醒词与讲解触发词重复或相近时，优先唤醒数字人。',
    items: [
      ['开始讲解', '数字人开启讲解功能后，在聆听时说完整的讲解触发词，例如“开始讲解”。请勿添加其他词语。'],
      ['结束讲解', '说出关闭词，例如“结束讲解”，即可回到聆听状态。'],
      ['切换模块', '说“打开资源展示”“打开智能体”或“打开数字人对话”。'],
      ['调节音量', '说“音量调到 60”即可调整媒体音量，数值为 0 到 100 的整数。'],
    ],
  },
  {
    title: '关联资源',
    icon: FolderOpenOutlined,
    hint: '打开资源会中断正在进行的回复。只收起菜单不会中断对话。',
    items: [
      ['单个资源', '数字人找到一个资源时，说“打开文件”，或点击消息里的资源名称。'],
      ['多个资源', '说“打开第二个文件”按序号选择，或说“打开”加上文件名。'],
      ['关闭资源', '点击“关闭”或“关闭资源”返回上一级。也可以从独立查看页直接返回资源库。'],
    ],
  },
  {
    title: '会话与超时',
    icon: ClockCircleOutlined,
    hint: '切换到资源展示或智能体后，当前对话进入待机。返回对话时可再次唤醒数字人。',
    items: [
      ['聆听 30 秒', '超时后回到待机，保留聊天窗口。再次唤醒即可继续。'],
      ['思考 60 秒', '超时后停止本次思考，回到聆听状态。'],
      ['待机 3 分钟', '若未再次唤醒，对话结束并清除上下文，保留聊天记录。'],
      ['记录与上下文', '返回同一数字人时保留记录和草稿，最多显示 100 条消息，携带最近 3 轮完整问答。刷新、切换数字人或退出登录后清空。'],
    ],
  },
  {
    title: '舞台与字幕',
    icon: MessageOutlined,
    hint: '舞台左上角会显示语音状态。浏览器朗读使用本机语音，音色可能与选择的语音包不同。',
    items: [
      ['切换镜头', '舞台左下角可切换全身、半身或近景。换镜头时可以继续对话。'],
      ['全屏展示', '点击镜头旁的全屏按钮。底部可输入问题、使用麦克风、打断播报或切换字幕，点击右上角“退出全屏”返回。'],
      ['字幕', '收起菜单或进入全屏后可查看同步字幕。可在设置中关闭字幕。语音不可用时仍会显示文字。'],
      ['形象加载', '写实模型加载失败时会显示备用角色。设备无法显示 3D 时会显示静态形象，点击“重试”可重新加载。'],
    ],
  },
  {
    title: '常见错误',
    icon: InfoCircleOutlined,
    hint: '对话异常时，可根据聊天记录里的错误提示排查。',
    items: [
      ['400', '请求格式错误'], ['401', '未授权'], ['403', '拒绝访问'], ['404', '接口不存在'],
      ['500', '服务器内部错误'], ['-1', '服务器超时或未响应'], ['其他', '未知错误'],
    ],
  },
];

export const ClientRulesPage: React.FC = () => {
  const [active, setActive] = useState(0);
  const section = SECTIONS[active];
  const SectionIcon = section.icon;
  return (
    <ClientPageShell title="使用说明" subtitle="了解如何唤醒数字人、开启讲解和查看关联资源。">
      <div className="ap-guide">
        <nav className="ap-panel" aria-label="使用说明目录">
          {SECTIONS.map(({ title, icon: Icon }, index) => (
            <button type="button" key={title} aria-pressed={active === index} onClick={() => setActive(index)}>
              <Icon />{title}<RightOutlined />
            </button>
          ))}
        </nav>
        <article key={section.title} className="ap-panel" aria-labelledby="ap-guide-title">
          <h2 id="ap-guide-title"><SectionIcon />{section.title}</h2>
          {active === 0 && <div className="ap-steps">
            <span><SoundOutlined />唤醒对话</span><RightOutlined />
            <span><SendOutlined />输入问题</span><RightOutlined />
            <span><FullscreenOutlined />全屏听讲</span><RightOutlined />
            <span><StopOutlined />打断追问</span>
          </div>}
          <p><BulbOutlined />{section.hint}</p>
          <dl>
            {section.items.map(([label, body]) => (
              <div key={label}><dt>{label}</dt><dd>{body}</dd></div>
            ))}
          </dl>
          <footer>参考《琥珀AI数字人（3D数字人）-技术方案》第四章及表 4、表 5、表 6。</footer>
        </article>
      </div>
    </ClientPageShell>
  );
};

export default ClientRulesPage;
