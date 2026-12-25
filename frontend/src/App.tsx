import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { queryClient } from '@/api/queryClient';
import { AuthProvider } from '@/contexts/AuthContext';
import { AppRouter } from '@/router/AppRouter';

export const App: React.FC = () => {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#405ae0',
          colorText: '#18294d',
          colorTextSecondary: '#576b90',
          colorBgLayout: '#f3f6fc',
          colorBgContainer: '#FFFFFF',
          colorBorder: '#d7e1f2',
          colorBorderSecondary: '#e6ecf6',
          borderRadius: 12,
          borderRadiusLG: 16,
          borderRadiusSM: 8,
          fontFamily: '"Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif',
          fontSize: 15,
          controlHeight: 40,
          boxShadowSecondary: '0 2px 4px rgba(15,23,42,.05), 0 18px 40px -22px rgba(15,23,42,.34)',
        },
      }}
    >
      <div className="hupo-ui ant-app">
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <AppRouter />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </div>
    </ConfigProvider>
  );
};

export default App;
