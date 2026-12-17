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
          colorPrimary: '#2246D8',
          colorText: '#0A0C10',
          colorTextSecondary: '#0A0C10',
          colorBgLayout: '#EDF0F4',
          colorBgContainer: '#FFFFFF',
          colorBorder: '#E2E7EE',
          colorBorderSecondary: '#E2E7EE',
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
