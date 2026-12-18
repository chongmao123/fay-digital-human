import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DesktopOutlined, LockOutlined, SettingOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Form, Input, Segmented, Space, Typography, message } from 'antd';
import { useAuth } from '@/contexts/AuthContext';
import { loadClientCredential } from '@/utils/storage';

interface LoginFormValues {
  account: string;
  password: string;
  remember30Days: boolean;
}

/**
 * 对应技术方案 4.1、5、6：
 * - 管理员与用户共用同一登录入口（单点登录）
 * - 支持“30天免登录”
 * - 客户端勾选/保存本地凭证后下次自动登录并直接进入加载页
 */
export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const [terminal, setTerminal] = useState<'client' | 'admin'>('client');
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<LoginFormValues>();
  const [msgApi, contextHolder] = message.useMessage();

  useEffect(() => {
    const savedClient = loadClientCredential();
    if (isAuthenticated && savedClient) {
      navigate('/client/loading', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const onFinish = async (values: LoginFormValues) => {
    setLoading(true);
    try {
      await login({ ...values, terminal });
      msgApi.success('登录成功');
      if (terminal === 'client') {
        navigate('/client/loading', { replace: true });
      } else {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (account: string, password: string, target: 'client' | 'admin') => {
    setTerminal(target);
    form.setFieldsValue({ account, password, remember30Days: true });
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at 20% 20%, #1e3a8a 0%, #090d16 70%)',
        padding: 20,
      }}
    >
      {contextHolder}
      <Card
        style={{
          width: 440,
          borderRadius: 16,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <Typography.Title level={3} style={{ marginBottom: 4 }}>
            琥珀AI数字人（3D数字人）
          </Typography.Title>
          <Typography.Text type="secondary">统一单点登录平台 · 客户端 / 管理端</Typography.Text>
        </div>

        <Segmented<'client' | 'admin'>
          block
          value={terminal}
          onChange={setTerminal}
          style={{ marginBottom: 20 }}
          options={[
            { label: '3D 客户端入口', value: 'client', icon: <DesktopOutlined /> },
            { label: '后台管理端入口', value: 'admin', icon: <SettingOutlined /> },
          ]}
        />

        <Form<LoginFormValues>
          form={form}
          layout="vertical"
          initialValues={{ account: 'admin', password: '123456', remember30Days: true }}
          onFinish={onFinish}
        >
          <Form.Item name="account" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
            <Input prefix={<UserOutlined />} placeholder="请输入账号" size="large" />
          </Form.Item>

          <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" size="large" />
          </Form.Item>

          <Form.Item name="remember30Days" valuePropName="checked">
            <Checkbox>
              {terminal === 'client' ? '记住账号密码（下次自动登录客户端）' : '30天免登录'}
            </Checkbox>
          </Form.Item>

          <Button type="primary" htmlType="submit" size="large" block loading={loading}>
            {terminal === 'client' ? '进入 3D 数字人客户端' : '进入后台管理端'}
          </Button>
        </Form>

        <Alert
          type="info"
          showIcon
          style={{ marginTop: 18 }}
          message="联调演示快捷填充"
          description={
            <Space wrap style={{ marginTop: 6 }}>
              <Button size="small" onClick={() => fillDemo('admin', '123456', 'admin')}>
                管理员 (admin)
              </Button>
              <Button size="small" onClick={() => fillDemo('teacher01', '123456', 'admin')}>
                普通用户工作台 (teacher01)
              </Button>
              <Button size="small" onClick={() => fillDemo('teacher01', '123456', 'client')}>
                3D客户端演示
              </Button>
            </Space>
          }
        />
      </Card>
    </div>
  );
};
