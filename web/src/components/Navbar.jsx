import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../utils/roles';
import { useRealtime } from '../context/RealtimeContext';
import api from '../api/client';
import LoadBoundary, { PartFailed } from './LoadBoundary';
import { Badge, Dropdown, Avatar, Button, Popover, Tag } from 'antd';
import { BellOutlined, MessageOutlined, SolutionOutlined, UserOutlined, LogoutOutlined, CheckCircleOutlined, PlusOutlined, FileTextOutlined, CalendarOutlined, HeartOutlined, DashboardOutlined, TeamOutlined, AuditOutlined, AppstoreOutlined, KeyOutlined, MenuOutlined, BankOutlined, MailOutlined } from '@ant-design/icons';

const ChangePasswordModal = lazy(() => import('./ChangePasswordModal'));
const NavDrawer = lazy(() => import('./NavDrawer'));
const NotificationList = lazy(() => import('./NotificationList'));

export default function Navbar() {
  const { user, logout, isCandidate, isCompany, isLecturer, isAdmin } = useAuth();
  const { unreadMessages, notificationTick } = useRealtime();
  const messagesPath = isCompany ? '/company/messages' : '/candidate/messages';
  const navigate = useNavigate();
  const location = useLocation();

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  // Phần ít dùng chỉ tải khi mở lần đầu, sau đó giữ lại để còn hiệu ứng đóng
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordMounted, setPasswordMounted] = useState(false);
  const openDrawer = () => { setDrawerMounted(true); setDrawerOpen(true); };
  const openPassword = () => { setPasswordMounted(true); setPasswordOpen(true); };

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
    // Theo user.id: hồ sơ được làm mới sau khi mở trang thì không tải lại thông báo
  }, [user?.id, notificationTick]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <LoadBoundary fallback={<PartFailed />}>
      <Suspense fallback={<div style={{ width: 340, height: 120 }} />}>
        <NotificationList
          notifications={notifications}
          unreadCount={unreadCount}
          onRead={markNotificationRead}
          onReadAll={markAllRead}
          onClose={() => setNotifOpen(false)}
        />
      </Suspense>
    </LoadBoundary>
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
        openPassword();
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
            aria-label="Mở menu"
            onClick={openDrawer}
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

      {drawerMounted && (
        <LoadBoundary fallback={drawerOpen && <PartFailed onClose={() => setDrawerOpen(false)} />}>
          <Suspense fallback={null}>
            <NavDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} onChangePassword={openPassword} displayName={getUserDisplayName()} />
          </Suspense>
        </LoadBoundary>
      )}
      {passwordMounted && (
        <LoadBoundary fallback={passwordOpen && <PartFailed onClose={() => setPasswordOpen(false)} />}>
          <Suspense fallback={null}>
            <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
          </Suspense>
        </LoadBoundary>
      )}
    </header>
  );
}
