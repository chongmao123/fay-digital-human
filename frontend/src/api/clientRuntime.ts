import { http, USE_MOCK } from './http';
import { visibleItems } from '@/utils/ownership';
import { mockQaPairs, mockResources } from './mockData';
import type { DriveSignals, WeatherInfo } from '@/types/client';
import type { DigitalHumanConfig, ResourceItem } from '@/types/digitalHuman';
import type { TtsVoiceOption } from '@/utils/voiceOptions';

export const CHAT_TIMEOUT_MS = 60_000;

export interface DialogueReplyResult {
  teacherName?: string;
  replyText: string;
  matchedResources: ResourceItem[];
  source: 'knowledge_base' | 'llm';
  drive?: DriveSignals;
}

interface Teacher {
  name: string;
  title?: string;
  research?: string;
  summary?: string;
  room?: string;
  email?: string;
  photo?: string;
  enabled: boolean;
}

const demoTeacher: Teacher = {
  name: '林知远', title: '副教授', research: '计算机图形学、虚拟现实与人机交互',
  summary: '主讲《计算机图形学》，指导学生完成交互式虚拟展厅与数字人项目。',
  room: '信息楼 302（演示）', enabled: true,
};

export const clientRuntimeApi = {
  async teacherProfile(name: string, signal: AbortSignal) {
    if (USE_MOCK) return name === demoTeacher.name ? demoTeacher : null;
    type Result = { code: number; data: { items: Teacher[]; total: number } };
    const result = await http.get<unknown, Result>('/teachers', { params: { keyword: name }, signal });
    if (result.code !== 0 || !result.data?.items || result.data.total > result.data.items.length) return null;
    const matches = result.data.items.filter((item) => item.enabled && item.name === name);
    return matches.length === 1 ? matches[0] : null;
  },
  async checkHotUpdate(): Promise<{ hasUpdate: boolean; latestVersion: string; files: string[] }> {
    if (USE_MOCK) {
      return {
        hasUpdate: true,
        latestVersion: '1.2.0',
        files: ['avatar_teacher_v1.2.pak', 'scene_exhibition_hall.pak', 'client_hotfix_1.2.0.zip'],
      };
    }
    return http.get('/client/hot-update');
  },

  async fetchWeather(): Promise<WeatherInfo> {
    if (USE_MOCK) {
      if (!navigator.onLine) {
        throw new Error('offline');
      }
      return {
        city: '北京',
        temperature: '6°C',
        condition: '晴',
        icon: 'sunny',
        updatedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      };
    }
    return http.get('/client/weather');
  },

  /**
   * 对应技术方案 4.3.1.1 & 4.4：
   * - 优先检索关联知识库
   * - 回复内容限制 <= 200 字
   * - 匹配后台资源关键词以关联显示资源
   */
  async sendDialogueMessage(params: {
    question: string;
    digitalHuman: DigitalHumanConfig;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    signal?: AbortSignal;
  }): Promise<DialogueReplyResult> {
    if (USE_MOCK) {
      await new Promise((r) => setTimeout(r, 700));
      params.signal?.throwIfAborted();
      const q = params.question.trim();

      // 1. 优先匹配关联问答知识库
      const matchedQa = mockQaPairs.find(
        (item) =>
          params.digitalHuman.knowledgeBaseIds.includes(item.kbId) &&
          (q.includes(item.question.slice(0, 4)) || item.question.includes(q)),
      );

      let replyText = '';
      let source: 'knowledge_base' | 'llm' = 'llm';

      if (q.includes(demoTeacher.name)) {
        const office = q.includes('办公室');
        return {
          teacherName: office ? undefined : demoTeacher.name, source: 'knowledge_base', matchedResources: [],
          replyText: office ? `林知远老师的办公室在${demoTeacher.room}。`
            : q.includes('研究') ? `林知远老师主要研究${demoTeacher.research}。`
            : '**林知远**老师主讲《计算机图形学》，带学生把三维场景和数字人用在虚拟展厅里。',
        };
      }
      if (matchedQa) {
        replyText = matchedQa.answer;
        source = 'knowledge_base';
      } else if (q.includes('宋词')) {
        replyText = '初读宋词，可以从两种风格入手。\n\n- **婉约**，读李清照《如梦令》，体会景物和情绪的呼应。\n- **豪放**，读苏轼《念奴娇·赤壁怀古》，感受开阔的意境。';
      } else if (q.includes('前后端分离')) {
        replyText = '前后端通过约定好的接口交换数据。\n\n1. **前端**收集问题、发送请求。\n2. **后端**查询知识库并返回回答。\n3. 前端展示文字，驱动数字人的口型和动作。';
      } else if (q.includes('展厅') || q.includes('宣传')) {
        replyText = '为您检索到企业智慧展厅相关介绍。琥珀AI数字人支持3D形象驱动、实时语音交互与多模态资源联动展示。';
      } else if (q.includes('白皮书') || q.includes('架构') || q.includes('技术')) {
        replyText = '琥珀AI数字人采用ASR流式识别、LLM流式推理、云端TTS语音合成与实时唇形同步技术，实现自然流畅的交互体验。';
      } else if (q.includes('一体机') || q.includes('模型') || q.includes('3D')) {
        replyText = '我们为您准备了智能交互一体机3D结构模型，您可以打开查看并360度旋转缩放细节。';
      } else {
        const recentRounds = params.history.slice(-6).length / 2;
        replyText = `您好！我是${params.digitalHuman.name}。针对您提到的“${q.slice(0, 24)}”，我已经结合上下文（当前保持${Math.min(3, Math.floor(recentRounds) + 1)}轮）为您整理了解答：您可以通过语音指令或点击菜单栏快速体验对话、讲解与资源展示功能。`;
      }

      // 4.4 第5条：数字人回答字数限制不超过200字
      if (replyText.length > 200) {
        replyText = `${replyText.slice(0, 197)}...`;
      }

      // 4.3.1.1：匹配后台资源关键词
      const matchedResources = mockResources.filter(
        (res) =>
          res.status === 'enabled' &&
          res.keywords.some((kw) => q.includes(kw) || replyText.includes(kw)),
      );

      return { replyText, matchedResources: visibleItems(matchedResources), source };
    }

    const reply = await http.post<unknown, DialogueReplyResult>('/client/chat', {
      digitalHumanId: params.digitalHuman.id,
      question: params.question,
      history: params.history.slice(-6),
    }, { signal: params.signal, timeout: CHAT_TIMEOUT_MS });
    // 教师平台的单人回答以姓名开头。名单、普通问答和 Fay 驱动回复不发起补查。
    const name = reply.replyText?.match(/^([\p{Script=Han}·]{2,12})[，（]/u)?.[1];
    const teacherName = reply.source === 'knowledge_base' && !reply.drive && name && params.question.includes(name)
      && /研究方向|办公室|邮箱|教授|讲师|老师/.test(reply.replyText + params.question) ? name : undefined;
    return { ...reply, teacherName, matchedResources: visibleItems(reply.matchedResources ?? []) };
  },

  /** 使用服务端 Edge TTS 合成语音，返回 audio/mpeg Blob。 */
  async synthesizeSpeech(params: {
    text: string;
    voice: string;
    rate?: number;
    signal?: AbortSignal;
  }): Promise<Blob> {
    // 演示账号没有 Fay 令牌。沿用对话层的浏览器朗读回退，避免向后端发送模拟对话。
    if (USE_MOCK) throw new Error('演示模式使用浏览器朗读');
    const { signal, ...body } = params;
    return http.post('/client/tts', body, {
      responseType: 'blob',
      timeout: 30000,
      signal,
    });
  },

  async listTtsVoices(): Promise<{ voices: TtsVoiceOption[]; defaultVoice: string }> {
    return http.get('/client/tts/voices');
  },
};
