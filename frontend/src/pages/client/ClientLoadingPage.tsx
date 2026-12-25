import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { clientRuntimeApi } from '@/api/clientRuntime';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/client-loading.css';

export const ClientLoadingPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isFetchedAfterMount, isError } = useQuery({
    queryKey: ['client', 'hot-update'],
    queryFn: clientRuntimeApi.checkHotUpdate,
    retry: false,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    // 版本检查只提供信息。慢请求不阻塞网页版，快速返回时留出短暂过渡。
    const delay = !isFetchedAfterMount ? 2500 : isError ? 1100 : 500;
    const timer = window.setTimeout(() => navigate('/client', { replace: true }), delay);
    return () => window.clearTimeout(timer);
  }, [navigate, isFetchedAfterMount, isError]);

  const status = !isFetchedAfterMount
    ? '正在检查客户端版本…'
    : isError
      ? '暂时无法检查版本，将继续进入舞台。'
      : data?.hasUpdate && data.latestVersion
        ? `客户端新版本 v${data.latestVersion} 可用，正在进入网页版…`
        : '正在进入数字人舞台…';

  return (
    <main className="amber-loading">
      <section aria-labelledby="loading-title">
        <div className="amber-loading-mark"><img src={amberMark} alt="" width="82" height="82" /></div>
        <h1 id="loading-title">琥珀 AI 数字人</h1>
        <p role="status">{status}</p>
      </section>
    </main>
  );
};

export default ClientLoadingPage;
