import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Checkbox, Form, Input, message } from 'antd';
import { useAuth } from '@/contexts/AuthContext';
import { SpringSegmented } from '@/components/motion/SpringSegmented';
import { loadClientCredential } from '@/utils/storage';

interface LoginFormValues {
  account: string;
  password: string;
  remember30Days: boolean;
}

const BRAND_POINTS = ['数字人对话', '讲解模式', '资源查看', '触屏 + 语音'];

/** 统一单点登录页：保留原有登录逻辑，只换成白拟物视觉。 */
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
    <div className="hp-auth-page">
      {contextHolder}
      <div className="hp-auth-shell">
        <section className="hp-auth-visual">
          <a className="hp-brand" href="/login">
            <span className="hp-logo" aria-hidden="true" />
            <span><b>琥珀</b><small>AI 数字人</small></span>
          </a>

          <div className="hp-auth-copy">
            <div className="hp-eyebrow">HUPO AI DIGITAL HUMAN · SIGN IN</div>
            <h1>让每一次接待，<br />都有一个听得见的回答。</h1>
            <p>登录后自动进入资源加载与待机画面。账号与密码保存在本地，下次启动自动登录。</p>
            <div className="hp-chips">
              {BRAND_POINTS.map((point) => <span className="hp-tag" key={point}>{point}</span>)}
            </div>
          </div>

          <div className="hp-auth-panel" aria-label="系统概览">
            <div className="hp-auth-panel-row"><span>终端形态</span><b>一体机 / 全屏</b></div>
            <div className="hp-auth-panel-row"><span>连接目标</span><b>Fay 5.6 + UE5</b></div>
            <div className="hp-auth-panel-row"><span>数字人区域</span><b>后端占位</b></div>
            <div className="hp-auth-panel-row"><span>联调模式</span><b>{import.meta.env.VITE_USE_MOCK !== 'false' ? '本地 Mock' : '真实后端'}</b></div>
          </div>
        </section>

        <section className="hp-auth-form">
          <div className="hp-auth-form-head">
            <div className="hp-eyebrow">欢迎回来</div>
            <h2>登录客户端 / 管理端</h2>
            <p>管理员与用户共用一个登录入口，按账号权限进入对应模块。</p>
          </div>

          <SpringSegmented<'client' | 'admin'>
            block
            value={terminal}
            onChange={setTerminal}
            ariaLabel="登录入口"
            options={[
              { label: '客户端入口', value: 'client' },
              { label: '管理端入口', value: 'admin' },
            ]}
          />

          <Form<LoginFormValues> form={form} layout="vertical" initialValues={{ account: 'admin', password: '123456', remember30Days: true }} onFinish={onFinish}>
            <Form.Item name="account" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
              <Input size="large" placeholder="请输入账号" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password size="large" placeholder="请输入密码" autoComplete="current-password" />
            </Form.Item>
            <Form.Item name="remember30Days" valuePropName="checked">
              <Checkbox>{terminal === 'client' ? '记住账号与密码，下次自动登录' : '30 天内免登录'}</Checkbox>
            </Form.Item>
            <button className="hp-btn hp-btn--primary hp-btn-block" type="submit" disabled={loading}>
              {loading ? '正在登录…' : terminal === 'client' ? '登录并继续加载' : '登录管理后台'}
            </button>
          </Form>

          <div className="hp-auth-demo">
            <b>联调演示快捷填充</b>
            <div className="hp-row" style={{ marginTop: 8 }}>
              <button type="button" className="hp-btn hp-btn--sm" onClick={() => fillDemo('admin', '123456', 'admin')}>管理员</button>
              <button type="button" className="hp-btn hp-btn--sm" onClick={() => fillDemo('teacher01', '123456', 'admin')}>用户工作台</button>
              <button type="button" className="hp-btn hp-btn--sm" onClick={() => fillDemo('teacher01', '123456', 'client')}>3D 客户端</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default LoginPage;
