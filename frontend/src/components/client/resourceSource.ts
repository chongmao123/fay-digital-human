export function getResourceSource(fileUrl: string) {
  try {
    const url = new URL(fileUrl, window.location.href);
    // 样例数据包含尚未提供的本地 PDF 和 FBX，避免向用户展示无效链接。
    if (!fileUrl.trim() || !['http:', 'https:'].includes(url.protocol)) return;
    if (url.origin === window.location.origin && url.pathname.startsWith('/mock/')) return;
    return url.href;
  } catch {
    return;
  }
}
