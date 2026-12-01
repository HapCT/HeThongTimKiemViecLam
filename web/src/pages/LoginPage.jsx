import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Form, Input, Button } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import './LoginPage.css';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || null;

  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async (values) => {
    setSubmitting(true);
    try {
      const res = await login(values.email, values.password);
      if (res?.success) {
        if (res.user.role === 'admin') {
          navigate('/admin/dashboard');
        } else if (res.user.role === 'company') {
          navigate('/company/dashboard');
        } else {
          navigate(redirectUrl && !redirectUrl.startsWith('/company') && !redirectUrl.startsWith('/admin') ? redirectUrl : '/jobs');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-page__box">
        <div className="login-page__head">
          <h1 className="login-page__title display">Đăng nhập</h1>
          <p className="login-page__desc">Dùng email và mật khẩu bạn đã đăng ký trên JobUTEHY.</p>
        </div>

        <div className="panel login-page__card">
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            className="login-page__form"
            requiredMark={false}
          >
            <Form.Item
              name="email"
              label="Email"
              rules={[
                { required: true, message: 'Vui lòng nhập email!' },
                { type: 'email', message: 'Email không đúng định dạng!' }
              ]}
            >
              <Input
                prefix={<UserOutlined className="login-page__icon" />}
                placeholder="ten@email.com"
                size="large"
                autoComplete="email"
              />
            </Form.Item>

            <Form.Item
              name="password"
              label="Mật khẩu"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu!' }]}
            >
              <Input.Password
                prefix={<LockOutlined className="login-page__icon" />}
                placeholder="Mật khẩu"
                size="large"
                autoComplete="current-password"
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              loading={submitting}
              block
              size="large"
              className="login-page__submit"
            >
              Đăng nhập
            </Button>
          </Form>
        </div>

        <p className="login-page__footer">
          Chưa có tài khoản?{' '}
          <Link to="/register">Đăng ký tài khoản mới</Link>
        </p>
      </div>
    </div>
  );
}
