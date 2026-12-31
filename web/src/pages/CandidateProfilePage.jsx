import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Form,
  Input,
  Button,
  Select,
  InputNumber,
  DatePicker,
  Avatar,
  message,
  Upload,
  Switch
} from 'antd';
import {
  UserOutlined,
  SaveOutlined,
  BankOutlined,
  TrophyOutlined,
  PhoneOutlined,
  EnvironmentOutlined,
  UploadOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { imageProblem, shrinkImage } from '../utils/shrinkImage';
import PageHeader from '../components/ui/PageHeader';
import './CandidateProfilePage.css';

const { TextArea } = Input;
const { Option } = Select;

export default function CandidateProfilePage() {
  const { user, updateProfile, refreshUser } = useAuth();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (user) {
      form.setFieldsValue({
        full_name: user.candidate_name || user.full_name,
        phone: user.phone,
        gender: user.gender || 'male',
        birth_date: user.birth_date ? dayjs(user.birth_date) : null,
        address: user.address,
        university: user.university || 'Trường Đại học Sư phạm Kỹ thuật Hưng Yên (UTEHY)',
        major: user.major || 'Kỹ thuật phần mềm',
        graduation_year: user.graduation_year || 2026,
        gpa: user.gpa || 3.65,
        bio: user.bio,
        avatar_url: user.avatar_url,
        // Cột mới có giá trị mặc định 1; tài khoản cũ chưa tải lại /auth/me thì coi như bật
        is_discoverable: user.is_discoverable !== 0
      });
    }
  }, [user]);

  const onFinish = async (values) => {
    setLoading(true);
    try {
      const payload = {
        ...values,
        birth_date: values.birth_date ? values.birth_date.format('YYYY-MM-DD') : null
      };
      await updateProfile(payload);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Hồ sơ sinh viên"
          description="Doanh nghiệp đọc phần này trước khi mở CV của bạn. Điền đủ học vấn và vài dòng giới thiệu để hồ sơ được chú ý."
        />

        <div className="profile-page__grid">
          {/* Tóm tắt bên trái */}
          <aside className="panel profile-summary">
            <Avatar
              size={96}
              src={user?.avatar_url}
              icon={<UserOutlined />}
              className="profile-summary__avatar"
            />
            <Upload
              name="image"
              accept=".jpg,.jpeg,.png,.webp"
              showUploadList={false}
              beforeUpload={(file) => {
                const problem = imageProblem(file);
                if (!problem) return true;
                message.error(problem);
                return Upload.LIST_IGNORE;
              }}
              customRequest={async ({ file, onSuccess, onError }) => {
                setUploadingAvatar(true);
                try {
                  const formData = new FormData();
                  formData.append('image', await shrinkImage(file, 800));
                  await api.post('/candidates/upload-avatar', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                  });
                  message.success('Cập nhật ảnh đại diện thành công!');
                  await refreshUser();
                  onSuccess();
                } catch (err) {
                  message.error(err.message || 'Lỗi khi tải ảnh đại diện');
                  onError(err);
                } finally {
                  setUploadingAvatar(false);
                }
              }}
            >
              <Button size="small" icon={<UploadOutlined />} loading={uploadingAvatar}>
                Đổi ảnh đại diện
              </Button>
            </Upload>

            <h2 className="profile-summary__name display">
              {user?.candidate_name || user?.full_name || 'Ứng viên sinh viên'}
            </h2>
            <p className="profile-summary__major">{user?.major || 'Chưa cập nhật chuyên ngành'}</p>

            <ul className="profile-summary__facts">
              <li>
                <BankOutlined />
                <span>{user?.university || 'Chưa cập nhật trường học'}</span>
              </li>
              <li>
                <TrophyOutlined />
                <span>
                  GPA tích luỹ: <strong>{user?.gpa ? `${user.gpa}/4.0` : 'Chưa cập nhật'}</strong>
                </span>
              </li>
              <li>
                <PhoneOutlined />
                <span>{user?.phone || 'Chưa cập nhật SĐT'}</span>
              </li>
              <li>
                <EnvironmentOutlined />
                <span>{user?.address || 'Chưa cập nhật địa chỉ'}</span>
              </li>
            </ul>
          </aside>

          {/* Biểu mẫu bên phải */}
          <div className="panel profile-form">
            <Form form={form} layout="vertical" onFinish={onFinish}>
              <h2 className="panel__title">Thông tin cá nhân</h2>
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="full_name"
                    label="Họ và tên"
                    rules={[{ required: true, message: 'Vui lòng nhập họ tên' }]}
                  >
                    <Input placeholder="Nhập họ và tên đầy đủ..." />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="phone" label="Số điện thoại liên hệ">
                    <Input placeholder="Nhập số điện thoại liên hệ..." />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item name="birth_date" label="Ngày sinh">
                    <DatePicker className="profile-form__full" format="DD/MM/YYYY" placeholder="Chọn ngày sinh" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="gender" label="Giới tính">
                    <Select>
                      <Option value="male">Nam</Option>
                      <Option value="female">Nữ</Option>
                      <Option value="other">Khác</Option>
                    </Select>
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="address" label="Địa chỉ hiện tại">
                <Input placeholder="Thành phố Hưng Yên / Cầu Giấy, Hà Nội" />
              </Form.Item>

              <Form.Item name="avatar_url" label="Đường dẫn ảnh đại diện (Avatar URL)">
                <Input placeholder="https://..." />
              </Form.Item>

              <h2 className="panel__title profile-form__section">Học vấn</h2>
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item name="university" label="Trường đại học">
                    <Input placeholder="Trường ĐH Sư phạm Kỹ thuật Hưng Yên" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="major" label="Chuyên ngành">
                    <Input placeholder="Kỹ thuật phần mềm" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item name="gpa" label="Điểm trung bình (GPA thang 4.0)">
                    <InputNumber min={0} max={4} step={0.01} className="profile-form__full" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="graduation_year" label="Năm tốt nghiệp dự kiến">
                    <InputNumber min={2020} max={2035} className="profile-form__full" />
                  </Form.Item>
                </Col>
              </Row>

              <h2 className="panel__title profile-form__section">Giới thiệu</h2>
              <Form.Item name="bio" label="Giới thiệu bản thân & Mục tiêu nghề nghiệp">
                <TextArea rows={4} placeholder="Tóm tắt ngắn gọn kỹ năng, dự án tâm đắc và định hướng thực tập..." />
              </Form.Item>

              <h2 className="panel__title profile-form__section">Hiển thị với doanh nghiệp</h2>
              <div className="profile-form__discover">
                <Form.Item name="is_discoverable" valuePropName="checked" noStyle>
                  <Switch id="is_discoverable" />
                </Form.Item>
                <label htmlFor="is_discoverable">
                  <strong>Cho doanh nghiệp tìm thấy tôi</strong>
                  <span>
                    Doanh nghiệp thấy tên, ảnh, trường, ngành, GPA và phần giới thiệu, rồi có thể mời bạn ứng tuyển.
                    Email, số điện thoại và CV chỉ gửi đi khi bạn nộp đơn. Tắt thì bạn không hiện trong tìm kiếm và không nhận lời mời.
                  </span>
                </label>
              </div>

              <div className="profile-form__footer">
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={<SaveOutlined />}
                  loading={loading}
                  size="large"
                >
                  Lưu thông tin hồ sơ
                </Button>
              </div>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
}
