import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLES, internshipsPath } from '../utils/roles';
import { useRealtime } from '../context/RealtimeContext';
import api from '../api/client';
import {
  Badge,
  Dropdown,
  Avatar,
  Button,
  Popover,
  List,
  Typography,
  Tag,
  Modal,
  Form,
  Input,
  message,
  Drawer
} from 'antd';
import {
  BellOutlined,
  MessageOutlined,
  SolutionOutlined,
  UserOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  PlusOutlined,
  FileTextOutlined,
  CalendarOutlined,
  HeartOutlined,
  DashboardOutlined,
  TeamOutlined,
  AuditOutlined,
  AppstoreOutlined,
  KeyOutlined,
  LockOutlined,
  MenuOutlined,
  BankOutlined,
  MailOutlined
} from '@ant-design/icons';

const { Text } = Typography;

export default function Navbar() {
  const { user, logout, isCandidate, isCompany, isLecturer, isAdmin } = useAuth();
  const { unreadMessages, notificationTick } = useRealtime();
  const messagesPath = isCompany ? '/company/messages' : '/candidate/messages';
  const navigate = useNavigate();
  const location = useLocation();

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const getUserDisplayName = () => {
    if (!user) return '';
    if (user.role === 'candidate') {
      return user.candidate_name || user.full_name || 'Sinh viên';
    }
    if (user.role === 'company') {
      return user.company_name || user.name || 'Doanh nghiệp';
    }
    if (user.role === 'lecturer') {
      return user.lecturer_name;
    }
    if (user.role === 'admin') {
      return 'Quản trị viên';
    }
    return user.email || 'Người dùng';
  };

  // Change Password Modal
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdForm] = Form.useForm();

  const handleChangePassword = async (values) => {
    if (values.newPassword !== values.confirmPassword) {
      message.error('Mật khẩu xác nhận không trùng khớp');
      return;
    }
    setChangingPwd(true);
    try {
      const res = await api.put('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword
      });
      message.success(res.message || 'Đổi mật khẩu thành công!');
      setChangePasswordOpen(false);
      pwdForm.resetFields();
    } catch (err) {
      message.error(err.message || 'Lỗi khi đổi mật khẩu');
    } finally {
      setChangingPwd(false);
    }
  };

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await api.get('/notifications');
      if (res?.data) {
        setNotifications(res.data);
        setUnreadCount(res.data.filter(n => !n.is_read).length);
      }
    } catch (e) {
      console.warn('Lỗi khi tải thông báo hệ thống:', e.message);
    }
  };

  // Thông báo mới được đẩy qua socket (notificationTick tăng); vẫn hỏi lại mỗi 60 giây phòng khi mất kết nối
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [user, notificationTick]);

  const markNotificationRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      fetchNotifications();
    } catch {}
  };

  const notificationContent = (
    <div style={{ width: 340, maxHeight: 420, overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid var(--line-soft)' }}>
        <Text strong>Thông báo ({unreadCount})</Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" onClick={markAllRead} style={{ padding: 0 }}>
            Đánh dấu đã đọc
          </Button>
        )}
      </div>
      <List
        dataSource={notifications}
        locale={{ emptyText: 'Chưa có thông báo nào' }}
        renderItem={(item) => (
          <List.Item
            onClick={() => {
              markNotificationRead(item.id);
              if (item.type === 'job' && isCandidate && item.ref_id) {
                setNotifOpen(false);
                navigate(`/jobs/${item.ref_id}`);
              } else if (item.type === 'internship') {
                setNotifOpen(false);
                // Phân nhiều sinh viên một lần thì thông báo không gắn một kỳ cụ thể: mở danh sách
                navigate(isCandidate || !item.ref_id ? internshipsPath(user.role) : `${internshipsPath(user.role)}/${item.ref_id}`);
              } else if (item.type === 'invitation') {
                // Sinh viên: lời mời nhận được; doanh nghiệp: lời mời đã gửi (bị từ chối)
                setNotifOpen(false);
                navigate(isCandidate ? '/candidate/invitations' : '/company/candidates?tab=sent');
              }
            }}
            style={{
              cursor: 'pointer',
              padding: '10px 8px',
              borderRadius: 8,
              background: item.is_read ? 'transparent' : 'var(--pine-tint)',
              marginBottom: 4
            }}
          >
            <List.Item.Meta
              avatar={<Avatar icon={<BellOutlined />} style={{ background: item.is_read ? 'var(--line)' : 'var(--pine)' }} />}
              title={<span style={{ fontSize: 13, fontWeight: item.is_read ? 500 : 700 }}>{item.title}</span>}
              description={<span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{item.body}</span>}
            />
          </List.Item>
        )}
      />
    </div>
  );

  const userMenuItems = [
    {
      key: 'profile',
      label: (
        <div style={{ padding: '4px 0' }}>
          <div style={{ fontWeight: 700 }}>
            {getUserDisplayName()}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{user?.email}</div>
        </div>
      ),
      disabled: true
    },
    { type: 'divider' },
    ...(isCandidate
      ? [
          {
            key: 'cand_profile',
            icon: <UserOutlined />,
            label: 'Hồ sơ cá nhân',
            onClick: () => navigate('/candidate/profile')
          },
          {
            key: 'cand_cv',
            icon: <FileTextOutlined />,
            label: 'Quản lý CV',
            onClick: () => navigate('/candidate/cvs')
          },
          {
            key: 'cand_apps',
            icon: <CheckCircleOutlined />,
            label: 'Việc làm đã nộp',
            onClick: () => navigate('/candidate/applications')
          },
          {
            key: 'cand_saved',
            icon: <HeartOutlined style={{ color: 'var(--brick)' }} />,
            label: 'Việc làm đã lưu',
            onClick: () => navigate('/candidate/saved')
          },
          {
            key: 'cand_interviews',
            icon: <CalendarOutlined />,
            label: 'Lịch phỏng vấn',
            onClick: () => navigate('/candidate/interviews')
          },
          {
            key: 'cand_internship',
            icon: <SolutionOutlined />,
            label: 'Theo dõi thực tập',
            onClick: () => navigate('/candidate/internship')
          },
          {
            key: 'cand_invitations',
            icon: <MailOutlined />,
            label: 'Lời mời & công ty quan tâm',
            onClick: () => navigate('/candidate/invitations')
          },
          {
            key: 'cand_messages',
            icon: <MessageOutlined />,
            label: 'Tin nhắn',
            onClick: () => navigate('/candidate/messages')
          }
        ]
      : []),
    ...(isCompany
      ? [
          {
            key: 'comp_dashboard',
            icon: <DashboardOutlined />,
            label: 'Bảng tin tuyển dụng',
            onClick: () => navigate('/company/dashboard')
          },
          {
            key: 'comp_applicants',
            icon: <TeamOutlined />,
            label: 'Danh sách ứng viên',
            onClick: () => navigate('/company/applicants')
          },
          {
            key: 'comp_candidates',
            icon: <UserOutlined />,
            label: 'Tìm kiếm ứng viên',
            onClick: () => navigate('/company/candidates')
          },
          {
            key: 'comp_interviews',
            icon: <CalendarOutlined />,
            label: 'Lịch phỏng vấn',
            onClick: () => navigate('/company/interviews')
          },
          {
            key: 'comp_internships',
            icon: <SolutionOutlined />,
            label: 'Theo dõi thực tập',
            onClick: () => navigate('/company/internships')
          },
          {
            key: 'comp_messages',
            icon: <MessageOutlined />,
            label: 'Tin nhắn',
            onClick: () => navigate('/company/messages')
          },
          {
            key: 'comp_profile',
            icon: <BankOutlined />,
            label: 'Hồ sơ doanh nghiệp',
            onClick: () => navigate('/company/profile')
          }
        ]
      : []),
    ...(isLecturer
      ? [
          {
            key: 'lect_internships',
            icon: <SolutionOutlined />,
            label: 'Sinh viên hướng dẫn',
            onClick: () => navigate('/lecturer/internships')
          }
        ]
      : []),
    ...(isAdmin
      ? [
          {
            key: 'admin_dashboard',
            icon: <DashboardOutlined />,
            label: 'Bảng điều khiển quản trị',
            onClick: () => navigate('/admin/dashboard')
          },
          {
            key: 'admin_review',
            icon: <AuditOutlined />,
            label: 'Kiểm duyệt tin tuyển dụng',
            onClick: () => navigate('/admin/jobs')
          },
          {
            key: 'admin_internships',
            icon: <SolutionOutlined />,
            label: 'Theo dõi thực tập',
            onClick: () => navigate('/admin/internships')
          },
          {
            key: 'admin_cats',
            icon: <AppstoreOutlined />,
            label: 'Quản lý ngành nghề',
            onClick: () => navigate('/admin/categories')
          },
          {
            key: 'admin_users',
            icon: <TeamOutlined />,
            label: 'Quản lý người dùng',
            onClick: () => navigate('/admin/users')
          }
        ]
      : []),
    { type: 'divider' },
    {
      key: 'change_password',
      icon: <KeyOutlined />,
      label: 'Đổi mật khẩu',
      onClick: () => {
        pwdForm.resetFields();
        setChangePasswordOpen(true);
      }
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      danger: true,
      onClick: logout
    }
  ];

  return (
    <header className={`site-header ${isCandidate || isCompany || isAdmin ? 'site-header--full' : ''}`}>
      <div className="header-container">
        {/* Logo Brand - Clean typography without icon */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, textDecoration: 'none' }}>
          <span className="display" style={{ fontSize: 23, fontWeight: 750, color: 'var(--ink)', lineHeight: 1 }}>
            Find&nbsp;<span style={{ color: 'var(--pine)' }}>Jobs</span>
          </span>
        </Link>

        {/* Navigation Links with pill style and NO line wrapping */}
        <nav className="nav-links-scroll desktop-only">
          <Link to="/" className={`nav-link-item ${location.pathname === '/' ? 'active' : ''}`}>
            Trang chủ
          </Link>
          <Link to="/jobs" className={`nav-link-item ${location.pathname.startsWith('/jobs') ? 'active' : ''}`}>
            Việc làm
          </Link>
          <Link to="/companies" className={`nav-link-item ${location.pathname.startsWith('/companies') ? 'active' : ''}`}>
            Doanh nghiệp
          </Link>

          {/* Candidate-specific quick links */}
          {isCandidate && (
            <>
              <Link to="/candidate/cvs" className={`nav-link-item ${location.pathname === '/candidate/cvs' ? 'active' : ''}`}>
                CV của tôi
              </Link>
              <Link to="/candidate/applications" className={`nav-link-item ${location.pathname === '/candidate/applications' ? 'active' : ''}`}>
                Đã ứng tuyển
              </Link>
              <Link to="/candidate/saved" className={`nav-link-item ${location.pathname === '/candidate/saved' ? 'active' : ''}`}>
                Đã lưu
              </Link>
              <Link to="/candidate/interviews" className={`nav-link-item ${location.pathname === '/candidate/interviews' ? 'active' : ''}`}>
                Lịch phỏng vấn
              </Link>
              <Link to="/candidate/internship" className={`nav-link-item ${location.pathname.startsWith('/candidate/internship') ? 'active' : ''}`}>
                Thực tập
              </Link>
            </>
          )}

          {/* Company-specific quick links */}
          {isCompany && (
            <>
              <Link to="/company/dashboard" className={`nav-link-item ${location.pathname === '/company/dashboard' ? 'active' : ''}`}>
                Bảng tin
              </Link>
              <Link to="/company/applicants" className={`nav-link-item ${location.pathname === '/company/applicants' ? 'active' : ''}`}>
                Ứng viên
              </Link>
              <Link to="/company/interviews" className={`nav-link-item ${location.pathname === '/company/interviews' ? 'active' : ''}`}>
                Lịch phỏng vấn
              </Link>
            </>
          )}

          {/* Admin-specific quick links */}
          {isAdmin && (
            <>
              <Link to="/admin/dashboard" className={`nav-link-item ${location.pathname === '/admin/dashboard' ? 'active' : ''}`}>
                Thống kê
              </Link>
              <Link to="/admin/jobs" className={`nav-link-item ${location.pathname === '/admin/jobs' ? 'active' : ''}`}>
                Duyệt tin
              </Link>
              <Link to="/admin/categories" className={`nav-link-item ${location.pathname === '/admin/categories' ? 'active' : ''}`}>
                Ngành nghề
              </Link>
              <Link to="/admin/users" className={`nav-link-item ${location.pathname === '/admin/users' ? 'active' : ''}`}>
                Tài khoản
              </Link>
            </>
          )}
        </nav>

        {/* Right Action Icons & Avatar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, whiteSpace: 'nowrap' }}>
          {user ? (
            <>
              {isCompany && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  aria-label="Đăng tin"
                  onClick={() => navigate('/company/dashboard?action=new')}
                  style={{
                    borderRadius: 8,
                    fontWeight: 600,
                    background: 'var(--pine)',
                    whiteSpace: 'nowrap',
                    height: 36,
                    padding: '0 14px'
                  }}
                >
                  <span className="header-post-label">Đăng tin</span>
                </Button>
              )}

              {(isCandidate || isCompany) && (
                <Badge count={unreadMessages} overflowCount={9} offset={[-2, 4]}>
                  <Button
                    shape="circle"
                    aria-label={unreadMessages ? `Tin nhắn, ${unreadMessages} chưa đọc` : 'Tin nhắn'}
                    title="Tin nhắn"
                    onClick={() => navigate(messagesPath)}
                    icon={<MessageOutlined style={{ fontSize: 16, color: 'var(--ink-2)' }} />}
                    style={{
                      border: '1px solid var(--line)',
                      background: 'var(--surface)',
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  />
                </Badge>
              )}

              {/* Notifications Popover */}
              <Popover content={notificationContent} trigger="click" placement="bottomRight" open={notifOpen} onOpenChange={setNotifOpen}>
                <Badge count={unreadCount} overflowCount={9} offset={[-2, 4]}>
                  <Button
                    shape="circle"
                    icon={<BellOutlined style={{ fontSize: 16, color: 'var(--ink-2)' }} />}
                    style={{
                      border: '1px solid var(--line)',
                      background: 'var(--surface)',
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  />
                </Badge>
              </Popover>

              {/* Current user badge & dropdown */}
              <Dropdown menu={{ items: userMenuItems }} placement="bottomRight" trigger={['click']}>
                <div className="user-card-pill desktop-only">
                  <Avatar
                    size={28}
                    src={user?.avatar_url || user?.logo_url}
                    icon={<UserOutlined />}
                    style={{
                      background:
                        user?.role === 'admin'
                          ? 'var(--ink)'
                          : user?.role === 'company'
                          ? 'var(--pine-dark)'
                          : 'var(--pine)',
                      flexShrink: 0
                    }}
                  />
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--ink)',
                      maxWidth: 130,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      display: 'inline-block'
                    }}
                  >
                    {getUserDisplayName()}
                  </span>
                  <Tag
                    className="header-role"
                    color={ROLES[user?.role]?.tagColor || 'blue'}
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      lineHeight: '18px',
                      margin: 0,
                      padding: '0 6px',
                      borderRadius: 4,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {(isAdmin ? 'Quản trị' : ROLES[user?.role]?.label || '').toUpperCase()}
                  </Tag>
                </div>
              </Dropdown>

              {/* Standalone Logout Button */}
              <button
                type="button"
                className="btn-logout-header desktop-only"
                onClick={logout}
                title="Đăng xuất khỏi hệ thống"
              >
                <span>Đăng xuất</span>
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
              <Link to="/login">
                <Button
                  style={{
                    borderRadius: 8,
                    fontWeight: 600,
                    height: 36,
                    padding: '0 16px',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)'
                  }}
                >
                  Đăng nhập
                </Button>
              </Link>
              {/* Đăng ký, hồ sơ, đăng xuất đã có trong Drawer nên ẩn trên điện thoại cho header không tràn ngang */}
              <Link to="/register" className="desktop-only">
                <Button
                  type="primary"
                  style={{
                    borderRadius: 8,
                    fontWeight: 600,
                    height: 36,
                    padding: '0 16px',
                    background: 'var(--pine)',
                    border: 'none'
                  }}
                >
                  Đăng ký
                </Button>
              </Link>
            </div>
          )}

          {/* Hamburger Menu for Mobile */}
          <Button
            className="mobile-only"
            type="text"
            icon={<MenuOutlined style={{ fontSize: 20, color: 'var(--ink-2)' }} />}
            onClick={() => setDrawerOpen(true)}
            style={{
              width: 38,
              height: 38,
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--line)',
              borderRadius: 8
            }}
          />
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      <Drawer
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="display" style={{ fontSize: 18, fontWeight: 750, color: 'var(--ink)' }}>
              Find&nbsp;<span style={{ color: 'var(--pine)' }}>Jobs</span>
            </span>
          </div>
        }
        placement="right"
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
        width={280}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {user && (
            <div style={{ paddingBottom: 16, borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar
                size={44}
                src={user?.avatar_url || user?.logo_url}
                icon={<UserOutlined />}
                style={{
                  background:
                    user?.role === 'admin'
                      ? 'var(--ink)'
                      : user?.role === 'company'
                      ? 'var(--pine-dark)'
                      : 'var(--pine)'
                }}
              />
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                  {getUserDisplayName()}
                </div>
                <Tag color={ROLES[user?.role]?.tagColor || 'blue'} style={{ marginTop: 4, borderRadius: 4 }}>
                  {(isAdmin ? 'Quản trị' : ROLES[user?.role]?.label || '').toUpperCase()}
                </Tag>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Link to="/" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/' ? 'active' : ''}`}>
              Trang chủ
            </Link>
            <Link to="/jobs" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/jobs') ? 'active' : ''}`}>
              Việc làm
            </Link>
            <Link to="/companies" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/companies') ? 'active' : ''}`}>
              Doanh nghiệp
            </Link>

            {isCandidate && (
              <>
                <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
                <Link to="/candidate/profile" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/profile' ? 'active' : ''}`}>
                  Hồ sơ cá nhân
                </Link>
                <Link to="/candidate/cvs" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/cvs' ? 'active' : ''}`}>
                  CV của tôi
                </Link>
                <Link to="/candidate/applications" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/applications' ? 'active' : ''}`}>
                  Việc đã ứng tuyển
                </Link>
                <Link to="/candidate/saved" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/saved' ? 'active' : ''}`}>
                  Việc làm đã lưu
                </Link>
                <Link to="/candidate/interviews" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/interviews' ? 'active' : ''}`}>
                  Lịch phỏng vấn
                </Link>
                <Link to="/candidate/internship" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/candidate/internship') ? 'active' : ''}`}>
                  Thực tập
                </Link>
                <Link to="/candidate/invitations" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/invitations' ? 'active' : ''}`}>
                  Lời mời & công ty quan tâm
                </Link>
                <Link to="/candidate/messages" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/candidate/messages' ? 'active' : ''}`}>
                  Tin nhắn{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
                </Link>
                <Link to="/company/profile" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/company/profile' ? 'active' : ''}`}>
                  Hồ sơ doanh nghiệp
                </Link>
              </>
            )}

            {isCompany && (
              <>
                <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
                <Link to="/company/dashboard" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/company/dashboard' ? 'active' : ''}`}>
                  Bảng điều khiển
                </Link>
                <Link to="/company/applicants" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/company/applicants' ? 'active' : ''}`}>
                  Quản lý ứng viên
                </Link>
                <Link to="/company/interviews" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/company/interviews' ? 'active' : ''}`}>
                  Lịch phỏng vấn
                </Link>
                <Link to="/company/internships" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/company/internships') ? 'active' : ''}`}>
                  Thực tập
                </Link>
                <Link to="/company/messages" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/company/messages' ? 'active' : ''}`}>
                  Tin nhắn{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
                </Link>
              </>
            )}

            {isLecturer && (
              <>
                <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
                <Link to="/lecturer/internships" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/lecturer') ? 'active' : ''}`}>
                  Sinh viên hướng dẫn
                </Link>
              </>
            )}

            {isAdmin && (
              <>
                <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
                <Link to="/admin/dashboard" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/admin/dashboard' ? 'active' : ''}`}>
                  Thống kê hệ thống
                </Link>
                <Link to="/admin/jobs" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/admin/jobs' ? 'active' : ''}`}>
                  Kiểm duyệt tin
                </Link>
                <Link to="/admin/internships" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname.startsWith('/admin/internships') ? 'active' : ''}`}>
                  Thực tập
                </Link>
                <Link to="/admin/categories" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/admin/categories' ? 'active' : ''}`}>
                  Quản lý ngành nghề
                </Link>
                <Link to="/admin/users" onClick={() => setDrawerOpen(false)} className={`nav-link-item ${location.pathname === '/admin/users' ? 'active' : ''}`}>
                  Quản lý người dùng
                </Link>
              </>
            )}
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {user ? (
              <>
                <Button
                  icon={<KeyOutlined />}
                  onClick={() => {
                    setDrawerOpen(false);
                    pwdForm.resetFields();
                    setChangePasswordOpen(true);
                  }}
                  style={{ width: '100%', borderRadius: 8 }}
                >
                  Đổi mật khẩu
                </Button>
                <Button
                  danger
                  type="primary"
                  icon={<LogoutOutlined />}
                  onClick={() => {
                    setDrawerOpen(false);
                    logout();
                  }}
                  style={{ width: '100%', borderRadius: 8 }}
                >
                  Đăng xuất
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setDrawerOpen(false)}>
                  <Button style={{ width: '100%', borderRadius: 8 }}>Đăng nhập</Button>
                </Link>
                <Link to="/register" onClick={() => setDrawerOpen(false)}>
                  <Button type="primary" style={{ width: '100%', borderRadius: 8, background: 'var(--pine)' }}>Đăng ký</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </Drawer>

      {/* Change Password Modal */}
      <Modal
        open={changePasswordOpen}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyOutlined style={{ color: 'var(--pine)' }} />
            <span>Đổi mật khẩu tài khoản</span>
          </div>
        }
        onCancel={() => setChangePasswordOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          form={pwdForm}
          layout="vertical"
          onFinish={handleChangePassword}
          style={{ marginTop: 16 }}
        >
          <Form.Item
            name="currentPassword"
            label="Mật khẩu hiện tại"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
              placeholder="Nhập mật khẩu hiện tại..."
            />
          </Form.Item>

          <Form.Item
            name="newPassword"
            label="Mật khẩu mới (tối thiểu 6 ký tự)"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới' },
              { min: 6, message: 'Mật khẩu phải có từ 6 ký tự trở lên' }
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
              placeholder="Nhập mật khẩu mới..."
            />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label="Xác nhận mật khẩu mới"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Vui lòng xác nhận mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('Mật khẩu xác nhận không khớp!'));
                }
              })
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
              placeholder="Nhập lại mật khẩu mới..."
            />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
            <Button onClick={() => setChangePasswordOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={changingPwd}
              style={{ background: 'var(--pine)' }}
            >
              Cập nhật mật khẩu
            </Button>
          </div>
        </Form>
      </Modal>
    </header>
  );
}
