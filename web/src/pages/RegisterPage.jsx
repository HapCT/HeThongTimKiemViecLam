import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Form,
  Input,
  Button,
  Radio,
  Row,
  Col,
  Space,
  Alert,
  message
} from 'antd';
import {
  UserOutlined,
  LockOutlined,
  PhoneOutlined,
  BankOutlined,
  BookOutlined
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import './RegisterPage.css';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'company' ? 'company' : 'candidate';
  const [role, setRole] = useState(initialRole);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [taxChecking, setTaxChecking] = useState(false);
  const [taxResult, setTaxResult] = useState(null);

  useEffect(() => {
    const r = searchParams.get('role');
    if (r === 'company' || r === 'candidate') {
      setRole(r);
    }
  }, [searchParams]);

  const handleVerifyTaxCode = async () => {
    const code = form.getFieldValue('taxCode');
    if (!code || code.trim().length < 10) {
      message.warning('Vui lòng nhập Mã số thuế gồm 10 hoặc 13 chữ số trước khi bấm kiểm tra');
      return;
    }
    const cleanCode = code.trim().replace(/\s+/g, '');
    setTaxChecking(true);
    try {
      const resp = await fetch(`https://api.vietqr.io/v2/business/${cleanCode}`);
      const resData = await resp.json();
      if (resData?.code === '00' && resData?.data) {
        const info = resData.data;
        setTaxResult({
          verified: true,
          name: info.name,
          address: info.address,
          status: info.status || 'NNT đang hoạt động'
        });
        form.setFieldsValue({
          companyName: info.name,
          address: info.address
        });
        message.success('Đã xác thực thành công dữ liệu Cục Thuế! Tên công ty và trụ sở đã được điền tự động.');
      } else {
        setTaxResult({
          verified: false,
          error: resData?.desc || 'Mã số thuế không tồn tại trên Cổng Dữ Liệu Thuế Quốc Gia hoặc đã ngừng hoạt động'
        });
        message.error('Mã số thuế không tồn tại trên hệ thống Thuế Việt Nam!');
      }
    } catch {
      message.error('Không thể kết nối đến máy chủ Cổng Thuế');
    } finally {
      setTaxChecking(false);
    }
  };

  const onFinish = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        email: values.email,
        password: values.password,
        role: role,
        phone: values.phone,
        ...(role === 'candidate'
          ? {
              fullName: values.fullName,
              university: values.university || 'ĐH Sư phạm Kỹ thuật Hưng Yên (UTEHY)',
              major: values.major || 'Công nghệ thông tin'
            }
          : {
              companyName: values.companyName,
              taxCode: values.taxCode,
              website: values.website,
              address: values.address
            })
      };

      const res = await register(payload);
      if (res?.success) {
        if (role === 'company') {
          navigate('/company/dashboard');
        } else {
          navigate('/candidate/profile');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="register-page">
      <div className="register-page__box">
        <div className="register-page__head">
          <h1 className="register-page__title display">Tạo tài khoản</h1>
          <p className="register-page__desc">
            Sinh viên tạo tài khoản để nộp hồ sơ và theo dõi kết quả. Doanh nghiệp tạo tài khoản để đăng tin tuyển dụng.
          </p>
        </div>

        <div className="panel register-page__card">
          {/* Role selector */}
          <div className="register-page__role">
            <span className="register-page__role-label" id="register-role-label">
              Bạn đăng ký với tư cách
            </span>
            <Radio.Group
              aria-labelledby="register-role-label"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              buttonStyle="solid"
              className="register-page__role-group"
              size="large"
            >
              <Radio.Button value="candidate">
                Sinh viên
              </Radio.Button>
              <Radio.Button value="company">
                Doanh nghiệp
              </Radio.Button>
            </Radio.Group>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            className="register-page__form"
            initialValues={{
              university: 'ĐH Sư phạm Kỹ thuật Hưng Yên (UTEHY)',
              major: 'Công nghệ thông tin'
            }}
          >
            {role === 'candidate' ? (
              <Form.Item
                name="fullName"
                label="Họ và tên sinh viên"
                rules={[{ required: true, message: 'Vui lòng nhập họ và tên' }]}
              >
                <Input
                  prefix={<UserOutlined className="register-page__icon" />}
                  placeholder="Ví dụ: Trần Văn Nam"
                  size="large"
                />
              </Form.Item>
            ) : (
              <>
                <Form.Item
                  name="taxCode"
                  label="Mã số thuế doanh nghiệp (MST)"
                  rules={[
                    { required: true, message: 'Vui lòng nhập Mã số thuế để xác thực pháp nhân!' },
                    { pattern: /^[0-9]{10}(-[0-9]{3})?$|^[0-9]{13}$/, message: 'Mã số thuế gồm 10 hoặc 13 chữ số (VD: 0101248141 hoặc 0100109106)' }
                  ]}
                  extra="Nhập MST rồi bấm Kiểm tra để lấy tên và địa chỉ công ty từ dữ liệu thuế."
                >
                  <Space.Compact className="register-page__tax">
                    <Input
                      placeholder="VD: 0101248141 (FPT), 0100109106 (Viettel)..."
                      size="large"
                    />
                    <Button
                      type="primary"
                      size="large"
                      loading={taxChecking}
                      onClick={handleVerifyTaxCode}
                    >
                      Kiểm tra
                    </Button>
                  </Space.Compact>
                </Form.Item>

                {taxResult && (
                  <div className="register-page__tax-result">
                    {taxResult.verified ? (
                      <Alert
                        type="success"
                        showIcon
                        message="Đã xác thực mã số thuế với dữ liệu Cục Thuế"
                        description={
                          <dl className="register-page__tax-info">
                            <div><dt>Tên pháp nhân</dt><dd><strong>{taxResult.name}</strong></dd></div>
                            <div><dt>Trạng thái</dt><dd>{taxResult.status}</dd></div>
                            <div><dt>Địa chỉ thuế</dt><dd>{taxResult.address}</dd></div>
                          </dl>
                        }
                      />
                    ) : (
                      <Alert
                        type="error"
                        showIcon
                        message="Không tìm thấy mã số thuế này"
                        description={taxResult.error}
                      />
                    )}
                  </div>
                )}

                <Form.Item
                  name="companyName"
                  label="Tên doanh nghiệp"
                  rules={[{ required: true, message: 'Vui lòng nhập tên công ty' }]}
                  extra={taxResult?.verified ? 'Đã tự động điền từ cơ sở dữ liệu Thuế' : undefined}
                >
                  <Input
                    prefix={<BankOutlined className="register-page__icon" />}
                    placeholder="Ví dụ: Công ty Cổ phần FPT"
                    size="large"
                  />
                </Form.Item>
              </>
            )}

            <Form.Item
              name="email"
              label="Email"
              rules={[
                { required: true, message: 'Vui lòng nhập email!' },
                { type: 'email', message: 'Email không đúng định dạng!' }
              ]}
            >
              <Input
                prefix={<UserOutlined className="register-page__icon" />}
                placeholder={role === 'candidate' ? 'sinhvien@utehy.edu.vn' : 'hr@company.com'}
                size="large"
              />
            </Form.Item>

            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="password"
                  label="Mật khẩu"
                  rules={[
                    { required: true, message: 'Vui lòng nhập mật khẩu!' },
                    { min: 6, message: 'Tối thiểu 6 ký tự' }
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="register-page__icon" />}
                    placeholder="••••••••"
                    size="large"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="confirmPassword"
                  label="Xác nhận mật khẩu"
                  dependencies={['password']}
                  rules={[
                    { required: true, message: 'Vui lòng xác nhận mật khẩu!' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) {
                          return Promise.resolve();
                        }
                        return Promise.reject(new Error('Mật khẩu xác nhận không khớp!'));
                      }
                    })
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="register-page__icon" />}
                    placeholder="••••••••"
                    size="large"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="phone"
              label="Số điện thoại liên hệ"
              rules={[{ required: true, message: 'Vui lòng nhập số điện thoại' }]}
            >
              <Input
                prefix={<PhoneOutlined className="register-page__icon" />}
                placeholder="0987654321"
                size="large"
              />
            </Form.Item>

            {role === 'candidate' && (
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item name="university" label="Trường đại học">
                    <Input prefix={<BankOutlined className="register-page__icon" />} size="large" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="major" label="Chuyên ngành">
                    <Input prefix={<BookOutlined className="register-page__icon" />} size="large" />
                  </Form.Item>
                </Col>
              </Row>
            )}

            {role === 'company' && (
              <>
                <Form.Item
                  name="website"
                  label="Website chính thức"
                >
                  <Input placeholder="https://congtyabc.com" size="large" />
                </Form.Item>

                <Form.Item
                  name="address"
                  label="Địa chỉ trụ sở công ty"
                  rules={[{ required: true, message: 'Vui lòng nhập địa chỉ trụ sở chính' }]}
                  extra={taxResult?.verified ? 'Đã tự động điền từ cơ sở dữ liệu Thuế' : undefined}
                >
                  <Input placeholder="Tầng 12, Keangnam Landmark, Hà Nội" size="large" />
                </Form.Item>
              </>
            )}

            <Button
              type="primary"
              htmlType="submit"
              loading={submitting}
              block
              size="large"
              className="register-page__submit"
            >
              {role === 'candidate' ? 'Tạo tài khoản sinh viên' : 'Tạo tài khoản doanh nghiệp'}
            </Button>
          </Form>
        </div>

        <p className="register-page__footer">
          Đã có tài khoản?{' '}
          <Link to="/login">Đăng nhập</Link>
        </p>
      </div>
    </div>
  );
}
