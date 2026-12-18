import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Progress, Typography } from 'antd';
import { clientRuntimeApi } from '@/api/clientRuntime';

/**
 * 对应技术方案 4.2 系统加载 & 4.6.1 固定提示：
 * - 右下角显示热更新资源下载进度
 * - 无资源更新时跳过直接进入客户端主界面
 */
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
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        background: 'radial-gradient(circle at 50% 35%, #1e3a5f 0%, #090d16 75%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#f8fafc',
      }}
    >
      <div
        style={{
          width: 96,
          height: 96,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #38bdf8, #2563eb)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 36,
          fontWeight: 700,
          boxShadow: '0 0 40px rgba(56, 189, 248, 0.45)',
          marginBottom: 24,
        }}
      >
        珀
      </div>
      <Typography.Title level={3} style={{ color: '#f8fafc', margin: 0 }}>
        欢迎使用『琥珀AI数字人』，正在加载中…
      </Typography.Title>
      <Typography.Text style={{ color: '#94a3b8', marginTop: 10 }}>
        正在初始化 3D 数字人渲染引擎与本地语音交互通道
      </Typography.Text>

      {/* 4.2 界面右下角显示下载进度 */}
      <div
        style={{
          position: 'absolute',
          right: 32,
          bottom: 28,
          width: 340,
          padding: '12px 16px',
          borderRadius: 12,
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
        }}
      >
        <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 6 }}>{statusText}</div>
        <Progress percent={progress} size="small" strokeColor="#38bdf8" trailColor="#1e293b" />
      </div>
    </div>
  );
};
