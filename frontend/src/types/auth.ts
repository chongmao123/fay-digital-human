export type UserRole = 'admin' | 'user';

export type ModulePermissionKey =
  | 'digital_human'
  | 'avatar'
  | 'background'
  | 'voice'
  | 'knowledge_doc'
  | 'knowledge_qa'
  | 'resource_video'
  | 'resource_doc'
  | 'resource_3d'
  | 'agent';

export interface PermissionOption {
  key: ModulePermissionKey;
  label: string;
  group: string;
}

export const MODULE_PERMISSION_OPTIONS: PermissionOption[] = [
  { key: 'digital_human', label: '数字人管理', group: '数字人配置' },
  { key: 'avatar', label: '形象管理', group: '数字人配置' },
  { key: 'background', label: '背景管理', group: '数字人配置' },
  { key: 'voice', label: '声音管理', group: '数字人配置' },
  { key: 'knowledge_doc', label: '文档知识库', group: '知识库管理' },
  { key: 'knowledge_qa', label: '问答知识库', group: '知识库管理' },
  { key: 'resource_video', label: '视频资源', group: '资源管理（二期）' },
  { key: 'resource_doc', label: '文档资源', group: '资源管理（二期）' },
  { key: 'resource_3d', label: '3D模型资源', group: '资源管理（二期）' },
  { key: 'agent', label: '智能体管理', group: '智能体管理（二期）' },
];

export interface UserAccount {
  id: string;
  username: string;
  account: string;
  role: UserRole;
  permissions: ModulePermissionKey[];
  status: 'enabled' | 'disabled';
  weatherCityCode?: string;
  weatherApiKeyConfigured?: boolean;
  createdAt: string;
}

export interface LoginPayload {
  account: string;
  password: string;
  remember30Days?: boolean;
  terminal?: 'client' | 'admin';
}

export interface AuthSession {
  token: string;
  user: UserAccount;
  expiresAt: number;
  remember30Days: boolean;
  /** 本地记住登录入口，服务端无须返回。 */
  terminal?: LoginPayload['terminal'];
}
