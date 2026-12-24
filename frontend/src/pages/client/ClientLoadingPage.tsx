import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clientRuntimeApi } from '@/api/clientRuntime';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/client-loading.css';

export const ClientLoadingPage: React.FC = () => {
  const navigate = useNavigate();
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('正在检查形象、背景与客户端热更新资源...');

  useEffect(() => {
    let active = true;

    const run = async () => {
      try {
        const updateInfo = await clientRuntimeApi.checkHotUpdate();
        if (!active) return;

        if (!updateInfo.hasUpdate || updateInfo.files.length === 0) {
          setProgress(100);
          navigate('/client', { replace: true });
          return;
        }

        let current = 0;
        const step = Math.ceil(100 / (updateInfo.files.length * 4));
        const timer = window.setInterval(() => {
          current = Math.min(100, current + step);
          if (!active) {
            window.clearInterval(timer);
            return;
          }
          const fileIndex = Math.min(
            updateInfo.files.length - 1,
            Math.floor((current / 100) * updateInfo.files.length),
          );
          setProgress(current);
          setStatusText(`正在下载更新包 v${updateInfo.latestVersion}：${updateInfo.files[fileIndex]}`);

          if (current >= 100) {
            window.clearInterval(timer);
            window.setTimeout(() => {
              if (active) navigate('/client', { replace: true });
            }, 350);
          }
        }, 120);
      } catch {
        if (active) navigate('/client', { replace: true });
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="amber-loading">
      <section aria-labelledby="loading-title">
        <div className="amber-loading-mark"><img src={amberMark} alt="" width="82" height="82" /></div>
        <h1 id="loading-title">琥珀 AI 数字人</h1>
        <div className="amber-loading-track">
          <span>{progress < 100 ? '正在准备数字人舞台' : '准备就绪'}</span>
          <strong>{progress}%</strong>
        </div>
        <progress max={100} value={progress} aria-label="加载进度" />
        <p role="status">{progress < 100 ? statusText : '即将进入客户端…'}</p>
      </section>
    </main>
  );
};

export default ClientLoadingPage;
