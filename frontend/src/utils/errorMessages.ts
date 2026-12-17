import type { AxiosError } from 'axios';

/**
 * 对应技术方案 4.6.3 错误提示码映射
 */
export function mapApiErrorMessage(statusOrCode?: number): string {
  switch (statusOrCode) {
    case 400:
      return '请求格式错误';
    case 401:
      return '未授权';
    case 403:
      return '拒绝访问';
    case 404:
      return '接口不存在';
    case 500:
      return '服务器内部错误';
    case -1:
      return '服务器超时或未响应';
    default:
      return '未知错误';
  }
}

export class ApiRequestError extends Error {
  public readonly code: number;

  constructor(code: number, message?: string) {
    super(message || mapApiErrorMessage(code));
    this.name = 'ApiRequestError';
    this.code = code;
  }
}

export function normalizeAxiosError(error: unknown): ApiRequestError {
  const axiosErr = error as AxiosError<{ message?: string; code?: number }>;
  if (axiosErr?.code === 'ECONNABORTED' || axiosErr?.message?.includes('timeout') || !axiosErr?.response) {
    return new ApiRequestError(-1, mapApiErrorMessage(-1));
  }
  const status = axiosErr.response.status;
  const backendMsg = axiosErr.response.data?.message;
  return new ApiRequestError(status, backendMsg || mapApiErrorMessage(status));
}
