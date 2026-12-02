import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Select,
  Typography,
  Avatar,
  message,
  Popconfirm,
  Input,
  Modal,
  Descriptions,
  Spin,
  Alert
} from 'antd';
import {
  UserOutlined,
  BankOutlined,
  LockOutlined,
  UnlockOutlined,
  SearchOutlined,
  FileExcelOutlined
} from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import PartnerModal from '../components/PartnerModal';
import { statusText } from '../utils/statusLabels';
import './AdminUsersPage.css';

const { Text } = Typography;
const { Option } = Select;

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [partnerEditing, setPartnerEditing] = useState(null); // dòng doanh nghiệp đang sửa trạng thái đối tác

  // Realtime Tax Modal
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [taxModalLoading, setTaxModalLoading] = useState(false);
  const [taxData, setTaxData] = useState(null);

  const checkLiveTax = async (taxCode, compName) => {
    if (!taxCode) {
      message.warning('Doanh nghiệp này chưa cập nhật Mã số thuế');
      return;
    }
    const clean = taxCode.trim().replace(/\s+/g, '');
    setTaxModalOpen(true);
    setTaxModalLoading(true);
    setTaxData(null);
    try {
      const resp = await fetch(`https://api.vietqr.io/v2/business/${clean}`);
      const resJson = await resp.json();
      if (resJson?.code === '00' && resJson?.data) {
        setTaxData({
          success: true,
          inputTax: taxCode,
          declaredName: compName,
          ...resJson.data
        });
      } else {
        setTaxData({
          success: false,
          inputTax: taxCode,
          declaredName: compName,
          error: resJson?.desc || 'Không tìm thấy dữ liệu mã số thuế trên cổng Cục Thuế Quốc Gia'
        });
      }
    } catch {
      setTaxData({
        success: false,
        inputTax: taxCode,
        declaredName: compName,
        error: 'Lỗi kết nối máy chủ dữ liệu thuế'
      });
    } finally {
      setTaxModalLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter, keyword]);

  async function fetchUsers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'all') params.append('role', roleFilter);
      if (keyword) params.append('keyword', keyword);

      const res = await api.get(`/admin/users?${params.toString()}`);
      if (res?.data) {
        setUsers(res.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const toggleUserStatus = async (user) => {
    const nextStatus = user.status === 'locked' ? 'active' : 'locked';
    try {
      await api.patch(`/admin/users/${user.id}/status`, { status: nextStatus });
      message.success(`Đã chuyển trạng thái tài khoản sang: ${statusText('user', nextStatus)}`);
      fetchUsers();
    } catch (err) {
      message.error(err.message);
    }
  };

  const roleText = {
    candidate: 'Sinh viên',
    company: 'Doanh nghiệp',
    admin: 'Quản trị viên'
  };

  const columns = [
    {
      title: 'Tài khoản',
      key: 'user',
      render: (_, record) => (
        <div className="ausers__account">
          <Avatar
            icon={record.role === 'company' ? <BankOutlined /> : <UserOutlined />}
            className={`ausers__avatar ausers__avatar--${record.role}`}
          />
          <div className="ausers__account-text">
            <div className="ausers__name">
              {record.candidate_name || record.company_name || 'Quản trị viên'}
            </div>
            <div className="ausers__email">{record.email}</div>
          </div>
        </div>
      )
    },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      key: 'role',
      render: (role) => (
        <span className={`ausers__role ausers__role--${role}`}>{roleText[role] || role}</span>
      )
    },
    {
      title: 'Thông tin chi tiết',
      key: 'details',
      render: (_, record) => {
        if (record.role === 'candidate') {
          return (
            <div className="ausers__details">
              <div>Trường: {record.university || 'UTEHY'}</div>
              <div>Ngành: {record.major || 'KTPM'} · SĐT: {record.candidate_phone || '---'}</div>
            </div>
          );
        }
        if (record.role === 'company') {
          return (
            <div className="ausers__details">
              <div className="ausers__tax">
                <span className="ausers__key">MST:</span>
                {record.tax_code ? (
                  <>
                    <code className="ausers__code">{record.tax_code}</code>
                    <Button
                      size="small"
                      type="link"
                      onClick={() => checkLiveTax(record.tax_code, record.company_name)}
                      className="ausers__tax-btn"
                    >
                      Đối soát realtime
                    </Button>
                    <a
                      href={`https://masothue.com/search?q=${record.tax_code}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ausers__link"
                    >
                      Cổng QG
                    </a>
                  </>
                ) : (
                  <span className="ausers__missing">Chưa có MST</span>
                )}
              </div>
              {record.website && (
                <div>
                  <span className="ausers__key">Website:</span>{' '}
                  <a
                    href={record.website.startsWith('http') ? record.website : `https://${record.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ausers__link"
                  >
                    {record.website}
                  </a>
                </div>
              )}
              {record.address && <div><span className="ausers__key">Trụ sở:</span> {record.address}</div>}
              {record.company_phone && <div><span className="ausers__key">SĐT:</span> {record.company_phone}</div>}
              <div className="ausers__partner">
                <span className="ausers__key">Đối tác:</span>{' '}
                {record.is_partner
                  ? <span className="ausers__partner-yes">Có{record.partner_since ? ` (từ ${record.partner_since})` : ''}</span>
                  : <span className="ausers__missing">Chưa</span>}
                <Button size="small" type="link" onClick={() => setPartnerEditing(record)} className="ausers__tax-btn">
                  Sửa
                </Button>
              </div>
            </div>
          );
        }
        return <span className="ausers__system">Hệ thống</span>;
      }
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (s) => <StatusTag kind="user" status={s === 'active' ? 'active' : 'locked'} />
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (d) => <span className="ausers__date">{new Date(d).toLocaleDateString('vi-VN')}</span>
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => {
        if (record.role === 'admin') return null;
        const isLocked = record.status === 'locked';
        return (
          <Popconfirm
            title={isLocked ? 'Mở khoá tài khoản này?' : 'Khoá tài khoản này?'}
            description={
              isLocked
                ? 'Tài khoản sẽ được cấp quyền đăng nhập lại bình thường.'
                : 'Tài khoản bị khoá sẽ không thể đăng nhập vào hệ thống.'
            }
            onConfirm={() => toggleUserStatus(record)}
            okText={isLocked ? 'Mở khoá' : 'Khoá tài khoản'}
            cancelText="Huỷ"
            okButtonProps={{ danger: !isLocked }}
          >
            <Button
              size="small"
              danger={!isLocked}
              icon={isLocked ? <UnlockOutlined /> : <LockOutlined />}
            >
              {isLocked ? 'Mở khoá' : 'Khoá'}
            </Button>
          </Popconfirm>
        );
      }
    }
  ];

  const handleExportUsers = async () => {
    if (users.length === 0) {
      message.warning('Không có dữ liệu người dùng để xuất');
      return;
    }
    const data = users.map((u, idx) => ({
      'STT': idx + 1,
      'Vai trò': u.role === 'admin' ? 'Quản trị viên' : u.role === 'company' ? 'Doanh nghiệp' : 'Sinh viên',
      'Tên người dùng / Đơn vị': u.role === 'company' ? u.company_name : u.candidate_name || 'Quản trị viên',
      'Email': u.email,
      'Số điện thoại': u.role === 'company' ? u.company_phone : u.candidate_phone || '',
      'Thông tin bổ sung': u.role === 'company' ? `MST: ${u.tax_code || '---'}` : `Trường: ${u.university || 'UTEHY'} - ${u.major || ''}`,
      'Trạng thái': u.status === 'active' ? 'Hoạt động' : 'Bị khóa',
      'Ngày tạo tài khoản': new Date(u.created_at).toLocaleDateString('vi-VN')
    }));

    const XLSX = await import('xlsx');

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'NguoiDung');
    XLSX.writeFile(workbook, `Danh_sach_tai_khoan_UTEHY_${new Date().toISOString().slice(0, 10)}.xlsx`);
    message.success('Xuất file Excel danh sách người dùng thành công!');
  };

  return (
    <div className="ausers">
      {partnerEditing && (
        <PartnerModal
          company={partnerEditing}
          onClose={() => setPartnerEditing(null)}
          onSaved={() => {
            setPartnerEditing(null);
            fetchUsers();
          }}
        />
      )}
      <div className="app-container">
        <PageHeader
          title="Tài khoản người dùng"
          description="Xem danh sách và kiểm soát quyền truy cập của sinh viên và doanh nghiệp."
          actions={
            <Button icon={<FileExcelOutlined />} onClick={handleExportUsers}>
              Xuất Excel
            </Button>
          }
        />

        <div className="ausers__filters">
          <Input
            prefix={<SearchOutlined className="ausers__search-icon" />}
            placeholder="Tìm theo email hoặc tên..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="ausers__search"
            allowClear
          />

          <Select
            value={roleFilter}
            onChange={setRoleFilter}
            className="ausers__role-filter"
          >
            <Option value="all">Tất cả vai trò</Option>
            <Option value="candidate">Sinh viên</Option>
            <Option value="company">Doanh nghiệp</Option>
            <Option value="admin">Quản trị viên</Option>
          </Select>
        </div>

        <section className="panel ausers__panel">
          <Table
            columns={columns}
            dataSource={users}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={{ pageSize: 10 }}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: (
                <EmptyState
                  title="Không có tài khoản nào"
                  description={
                    keyword || roleFilter !== 'all'
                      ? 'Không có tài khoản khớp bộ lọc. Thử từ khoá khác hoặc chọn "Tất cả vai trò".'
                      : 'Tài khoản sinh viên và doanh nghiệp sẽ hiện ở đây sau khi đăng ký.'
                  }
                />
              )
            }}
          />
        </section>

        {/* Realtime Tax Verification Modal */}
        <Modal
          title="Đối soát mã số thuế với Cục Thuế"
          open={taxModalOpen}
          onCancel={() => setTaxModalOpen(false)}
          footer={[
            <Button key="close" type="primary" onClick={() => setTaxModalOpen(false)}>
              Đóng
            </Button>
          ]}
          width={620}
        >
          {taxModalLoading ? (
            <div className="ausers__tax-loading">
              <Spin size="large" />
              <div>Đang kết nối cổng dữ liệu thuế quốc gia...</div>
            </div>
          ) : taxData ? (
            taxData.success ? (
              <div className="ausers__tax-result">
                <Alert
                  type="success"
                  showIcon
                  message="Mã số thuế hợp lệ, doanh nghiệp đang hoạt động"
                  description="Doanh nghiệp này đã được đăng ký và hoạt động hợp pháp theo dữ liệu Cục Thuế Việt Nam."
                  className="ausers__tax-alert"
                />
                <Descriptions bordered column={1} size="small">
                  <Descriptions.Item label="Mã số thuế">{taxData.id || taxData.inputTax}</Descriptions.Item>
                  <Descriptions.Item label="Tên pháp nhân (Thuế)"><strong>{taxData.name}</strong></Descriptions.Item>
                  <Descriptions.Item label="Tên khai báo">{taxData.declaredName}</Descriptions.Item>
                  <Descriptions.Item label="Tình trạng NNT">
                    <StatusTag kind="user" status="active">{taxData.status || 'NNT đang hoạt động'}</StatusTag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Địa chỉ trụ sở">{taxData.address}</Descriptions.Item>
                </Descriptions>
              </div>
            ) : (
              <div className="ausers__tax-result">
                <Alert
                  type="error"
                  showIcon
                  message="Mã số thuế không hợp lệ"
                  description={taxData.error}
                  className="ausers__tax-alert"
                />
                <Text type="secondary">
                  Mã số thuế khai báo: <strong>{taxData.inputTax}</strong> không tìm thấy trong cơ sở dữ liệu doanh nghiệp nhà nước hoặc đã bị đóng mã số thuế. Quản trị viên nên từ chối hoặc khoá tài khoản này.
                </Text>
              </div>
            )
          ) : null}
        </Modal>
      </div>
    </div>
  );
}
