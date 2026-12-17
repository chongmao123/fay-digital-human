import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clientRuntimeApi } from '@/api/clientRuntime';

/** 加载页：保留热更新逻辑，换成白拟物欢迎页。 */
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
    <div className="hp-loader-page">
      <div className="hp-loader-center">
        <span className="hp-logo hp-logo--lg" aria-hidden="true" />
        <div className="hp-eyebrow">CLIENT · LOADING</div>
        <h1>琥珀 AI 数字人</h1>
        <p className="hp-lead">欢迎使用『琥珀AI数字人』，正在加载中…</p>
        <span className="hp-spinner" aria-hidden="true" />
        <div className="hp-loader-steps">
          <span>校验资源版本</span><i>→</i><span>检查资源更新</span><i>→</i><span>下载更新文件</span><i>→</i><span>进入系统</span>
        </div>
      </div>

      <aside className="hp-loader-progress" aria-label="资源更新进度">
        <div className="hp-row"><b>资源更新</b><span className="hp-spacer" /><b className="hp-mono">{progress}%</b></div>
        <div className="hp-bar"><i style={{ width: `${progress}%` }} /></div>
        <div className="hp-loader-grid">
          <span>资源包 v2026.12.16</span><span>1 个更新</span>
          <span>已下载 {Math.round(progress * 1.68)} MB</span><span>共 168 MB</span>
          <span>下载速度 12.4 MB/s</span><span>文件 3 / 6</span>
        </div>
        <div className="hp-note" style={{ marginTop: 10 }}>{statusText}</div>
      </aside>
    </div>
  );
};

export default ClientLoadingPage;
