import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  // Note: Only non-VITE_ variables in .env are read here on the Node side;
  // never place secrets in VITE_* variables since they are bundled into client assets.
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = env.BACKEND_PROXY_TARGET || 'http://127.0.0.1:8000';

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'antd-vendor': ['antd', '@ant-design/icons'],
            'three-vendor': ['three'],
            'echarts-vendor': ['echarts'],
          },
        },
      },
    },
    server: {
      port: 5173,
      host: true,
      // 静态模型/贴图体积大且常被编辑器占用；编辑器原子保存的临时目录也会触发 EBUSY。
      // 大体积 GLB/贴图（含 avatars）在 Windows 上被浏览器读取时可能触发 EBUSY 导致 Vite 崩溃。
      watch: { ignored: ['**/public/models/**', '**/public/avatars/**', '**/.*.tmpdir/**'] },
      proxy: {
        '/api': {
          target: backendOrigin,
          changeOrigin: true,
          ws: true,
        },
        '/ws': {
          target: backendOrigin.replace(/^http/, 'ws'),
          ws: true,
          changeOrigin: true,
        },
        '/ue-stream': {
          target: 'http://127.0.0.1:8090',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ue-stream/, ''),
        },
      },
    },
  };
});
