import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Checkbox, Form, Input, Segmented, message } from 'antd';
import {
  ArrowRightOutlined, ControlOutlined, DesktopOutlined, LoadingOutlined,
  LockOutlined, SafetyCertificateOutlined, UserOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/contexts/AuthContext';
import { loadClientCredential } from '@/utils/storage';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/login.css';

interface LoginFormValues {
  account: string;
  password: string;
  remember30Days: boolean;
}

/** 客户端和管理端共用登录入口。 */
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
    <main className="amber-login">
      {contextHolder}
      <section className="amber-portrait" aria-label="琥珀 AI 数字人">
        <a className="amber-wordmark" href="/login">
          <img src={amberMark} alt="" width="44" height="44" />
          琥珀 AI 数字人
        </a>
        <div className="amber-intro">
          <div className="amber-voiceprint" aria-hidden="true">
            <i /><i /><i /><i /><i /><i /><i /><i /><i />
          </div>
          <h2>你好，我是小珀</h2>
          <p>你的 AI 数字人助手，随时为你解答与讲解。</p>
        </div>
      </section>

      <section className="amber-signin" aria-labelledby="signin-title">
        <div className="amber-credentials">
          <header>
            <h1 id="signin-title">欢迎回来</h1>
            <p>{terminal === 'client' ? '登录客户端，开始与数字人对话' : '登录管理端，进入你的工作台'}</p>
          </header>

          <Segmented<'client' | 'admin'>
            block
            value={terminal}
            onChange={setTerminal}
            options={[
              { label: '客户端', value: 'client', icon: <DesktopOutlined aria-hidden="true" /> },
              { label: '管理端', value: 'admin', icon: <ControlOutlined aria-hidden="true" /> },
            ]}
          />

          <Form<LoginFormValues>
            form={form}
            layout="vertical"
            requiredMark={false}
            initialValues={{ account: 'admin', password: '123456', remember30Days: true }}
            onFinish={onFinish}
          >
            <Form.Item name="account" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
              <Input size="large" prefix={<UserOutlined />} placeholder="请输入账号" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password size="large" prefix={<LockOutlined />} placeholder="请输入密码" autoComplete="current-password" />
            </Form.Item>
            <Form.Item className="amber-remember" name="remember30Days" valuePropName="checked">
              <Checkbox>{terminal === 'client' ? '记住账号与密码，下次自动登录' : '30 天内免登录'}</Checkbox>
            </Form.Item>
            <button className="amber-submit" type="submit" disabled={loading}>
              {loading ? <>正在登录 <LoadingOutlined aria-hidden="true" /></> : <>登录 <ArrowRightOutlined aria-hidden="true" /></>}
            </button>
          </Form>

          <div className="amber-demo">
            <p>快速填充演示账号</p>
            <div>
              <button type="button" onClick={() => fillDemo('teacher01', '123456', 'client')}>
                <DesktopOutlined aria-hidden="true" />3D 客户端
              </button>
              <button type="button" onClick={() => fillDemo('teacher01', '123456', 'admin')}>
                <UserOutlined aria-hidden="true" />用户工作台
              </button>
              <button type="button" onClick={() => fillDemo('admin', '123456', 'admin')}>
                <SafetyCertificateOutlined aria-hidden="true" />管理员
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default LoginPage;
