import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Col, Form, Input, Row, Select, Upload, message } from 'antd';
import { SaveOutlined, UploadOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { shrinkImage } from '../utils/shrinkImage';
import PageHeader from '../components/ui/PageHeader';
import CompanyMark from '../components/ui/CompanyMark';
import CompanyMediaPanel from '../components/CompanyMediaPanel';
import './CandidateProfilePage.css';
import './CompanyProfilePage.css';

const { TextArea } = Input;

const SIZE_OPTIONS = ['Dưới 50 nhân viên', '50-200 nhân viên', '200-500 nhân viên', '500-1000 nhân viên', '1000+ nhân viên'];
const MAX_LOGO_MB = 2;
const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Hồ sơ doanh nghiệp: logo và thông tin hiện ở trang công ty, thẻ tin, chat
export default function CompanyProfilePage() {
  const { user, updateProfile, refreshUser } = useAuth();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!user) return;
    // /auth/me đặt tên cột doanh nghiệp khác với sinh viên (company_address, company_phone...)
    form.setFieldsValue({
      name: user.company_name || user.name,
      tax_code: user.tax_code,
      industry: user.industry,
      size: user.size,
      address: user.company_address,
      phone: user.company_phone,
      website: user.website,
      description: user.company_description
    });
  }, [user, form]);

  const onFinish = async (values) => {
    setSaving(true);
    try {
      // Ô để trống gửi '' để xoá được giá trị cũ (null thì máy chủ giữ nguyên)
      const payload = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v ?? '']));
      await updateProfile(payload);
    } finally {
      setSaving(false);
    }
  };

  const beforeUpload = (file) => {
    if (!LOGO_TYPES.includes(file.type)) {
      message.error('Logo phải là ảnh JPG, PNG hoặc WEBP');
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_LOGO_MB * 1024 * 1024) {
      message.error(`Logo tối đa ${MAX_LOGO_MB} MB`);
      return Upload.LIST_IGNORE;
    }
    return true;
  };

  const uploadLogo = async ({ file, onSuccess, onError }) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', await shrinkImage(file, 600));
      await api.post('/companies/upload-logo', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
      message.success('Đã cập nhật logo');
      onSuccess();
    } catch (err) {
      message.error(err.message || 'Không tải được logo');
      onError(err);
    } finally {
      setUploading(false);
    }
  };

  const companyName = user?.company_name || user?.name || 'Doanh nghiệp';

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Hồ sơ doanh nghiệp"
          description="Sinh viên thấy logo và các thông tin này ở trang công ty, trên mỗi tin tuyển dụng và trong tin nhắn."
        />

        <div className="profile-page__grid">
          <aside className="panel profile-summary">
            <CompanyMark name={companyName} logoUrl={user?.logo_url} size={112} />
            <Upload
              name="image"
              accept=".jpg,.jpeg,.png,.webp"
              showUploadList={false}
              beforeUpload={beforeUpload}
              customRequest={uploadLogo}
            >
              <Button size="small" icon={<UploadOutlined />} loading={uploading}>
                {user?.logo_url ? 'Đổi logo' : 'Tải logo lên'}
              </Button>
            </Upload>
            <p className="company-profile__hint">JPG, PNG hoặc WEBP, tối đa {MAX_LOGO_MB} MB. Ảnh vuông nhìn rõ nhất.</p>

            <h2 className="profile-summary__name display">{companyName}</h2>
            <p className="profile-summary__major">{user?.industry || 'Chưa cập nhật lĩnh vực'}</p>
            <p className={`company-profile__partner${user?.is_partner ? ' is-partner' : ''}`}>
              {user?.is_partner
                ? `Đối tác của Khoa CNTT${user.partner_since ? ` từ ${user.partner_since}` : ''}`
                : 'Chưa là đối tác của khoa. Liên hệ văn phòng khoa để ký thoả thuận nhận thực tập sinh.'}
            </p>
            {user?.company_id && (
              <Link to={`/companies/${user.company_id}`} className="company-profile__public">
                Xem trang công ty như sinh viên thấy
              </Link>
            )}
          </aside>

          <div className="panel profile-form">
            <Form form={form} layout="vertical" onFinish={onFinish}>
              <h2 className="panel__title">Thông tin chung</h2>
              <Row gutter={16}>
                <Col xs={24} md={14}>
                  <Form.Item
                    name="name"
                    label="Tên doanh nghiệp"
                    rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên doanh nghiệp' }]}
                  >
                    <Input maxLength={255} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={10}>
                  <Form.Item name="tax_code" label="Mã số thuế">
                    <Input maxLength={20} />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} md={14}>
                  <Form.Item name="industry" label="Lĩnh vực">
                    <Input maxLength={150} placeholder="VD: Công nghệ thông tin / Phần mềm" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={10}>
                  <Form.Item name="size" label="Quy mô">
                    <Select allowClear placeholder="Chọn quy mô" options={SIZE_OPTIONS.map((s) => ({ value: s, label: s }))} />
                  </Form.Item>
                </Col>
              </Row>

              <h2 className="panel__title profile-form__section">Liên hệ</h2>
              <Form.Item name="address" label="Địa chỉ">
                <Input maxLength={255} placeholder="Số nhà, đường, quận/huyện, tỉnh/thành" />
              </Form.Item>
              <Row gutter={16}>
                <Col xs={24} md={10}>
                  <Form.Item name="phone" label="Số điện thoại">
                    <Input maxLength={20} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={14}>
                  <Form.Item
                    name="website"
                    label="Website"
                    rules={[{ pattern: /^https?:\/\/\S+$/i, message: 'Website phải bắt đầu bằng http:// hoặc https://' }]}
                  >
                    <Input maxLength={255} placeholder="https://..." />
                  </Form.Item>
                </Col>
              </Row>

              <h2 className="panel__title profile-form__section">Giới thiệu</h2>
              <Form.Item name="description" label="Giới thiệu doanh nghiệp">
                <TextArea rows={5} maxLength={5000} placeholder="Doanh nghiệp làm gì, môi trường làm việc, sinh viên thực tập sẽ học được gì..." />
              </Form.Item>

              <div className="profile-form__footer">
                <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving} size="large">
                  Lưu hồ sơ doanh nghiệp
                </Button>
              </div>
            </Form>
          </div>
        </div>

        {user?.company_id && (
          <CompanyMediaPanel companyId={user.company_id} coverUrl={user.cover_url} onCoverChange={refreshUser} />
        )}
      </div>
    </div>
  );
}
