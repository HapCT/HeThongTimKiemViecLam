import { Link, useLocation } from 'react-router-dom';
import { Avatar, Button, Tag, Drawer } from 'antd';
import { UserOutlined, LogoutOutlined, KeyOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { ROLES } from '../utils/roles';

// Menu trên điện thoại, tải khi bấm mở
export default function NavDrawer({ open, onClose, onChangePassword, displayName }) {
  const { user, logout, isCandidate, isCompany, isLecturer, isAdmin } = useAuth();
  const { unreadMessages } = useRealtime();
  const location = useLocation();

  return (
    <Drawer
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="display" style={{ fontSize: 18, fontWeight: 750, color: 'var(--ink)' }}>
            Find&nbsp;<span style={{ color: 'var(--pine)' }}>Jobs</span>
          </span>
        </div>
      }
      placement="right"
      onClose={onClose}
      open={open}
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
                {displayName}
              </div>
              <Tag color={ROLES[user?.role]?.tagColor || 'blue'} style={{ marginTop: 4, borderRadius: 4 }}>
                {(isAdmin ? 'Quản trị' : ROLES[user?.role]?.label || '').toUpperCase()}
              </Tag>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Link to="/" onClick={onClose} className={`nav-link-item ${location.pathname === '/' ? 'active' : ''}`}>
            Trang chủ
          </Link>
          <Link to="/jobs" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/jobs') ? 'active' : ''}`}>
            Việc làm
          </Link>
          <Link to="/companies" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/companies') ? 'active' : ''}`}>
            Doanh nghiệp
          </Link>

          {isCandidate && (
            <>
              <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
              <Link to="/candidate/profile" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/profile' ? 'active' : ''}`}>
                Hồ sơ cá nhân
              </Link>
              <Link to="/candidate/cvs" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/cvs' ? 'active' : ''}`}>
                CV của tôi
              </Link>
              <Link to="/candidate/applications" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/applications' ? 'active' : ''}`}>
                Việc đã ứng tuyển
              </Link>
              <Link to="/candidate/saved" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/saved' ? 'active' : ''}`}>
                Việc làm đã lưu
              </Link>
              <Link to="/candidate/interviews" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/interviews' ? 'active' : ''}`}>
                Lịch phỏng vấn
              </Link>
              <Link to="/candidate/internship" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/candidate/internship') ? 'active' : ''}`}>
                Thực tập
              </Link>
              <Link to="/candidate/invitations" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/invitations' ? 'active' : ''}`}>
                Lời mời & công ty quan tâm
              </Link>
              <Link to="/candidate/messages" onClick={onClose} className={`nav-link-item ${location.pathname === '/candidate/messages' ? 'active' : ''}`}>
                Tin nhắn{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
              </Link>
            </>
          )}

          {isCompany && (
            <>
              <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
              <Link to="/company/dashboard" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/dashboard' ? 'active' : ''}`}>
                Bảng điều khiển
              </Link>
              <Link to="/company/applicants" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/applicants' ? 'active' : ''}`}>
                Quản lý ứng viên
              </Link>
              <Link to="/company/candidates" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/candidates' ? 'active' : ''}`}>
                Tìm ứng viên
              </Link>
              <Link to="/company/interviews" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/interviews' ? 'active' : ''}`}>
                Lịch phỏng vấn
              </Link>
              <Link to="/company/internships" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/company/internships') ? 'active' : ''}`}>
                Thực tập
              </Link>
              <Link to="/company/messages" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/messages' ? 'active' : ''}`}>
                Tin nhắn{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
              </Link>
              <Link to="/company/profile" onClick={onClose} className={`nav-link-item ${location.pathname === '/company/profile' ? 'active' : ''}`}>
                Hồ sơ doanh nghiệp
              </Link>
            </>
          )}

          {isLecturer && (
            <>
              <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
              <Link to="/lecturer/internships" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/lecturer') ? 'active' : ''}`}>
                Sinh viên hướng dẫn
              </Link>
            </>
          )}

          {isAdmin && (
            <>
              <div style={{ height: 1, background: 'var(--line-soft)', margin: '8px 0' }} />
              <Link to="/admin/dashboard" onClick={onClose} className={`nav-link-item ${location.pathname === '/admin/dashboard' ? 'active' : ''}`}>
                Thống kê hệ thống
              </Link>
              <Link to="/admin/jobs" onClick={onClose} className={`nav-link-item ${location.pathname === '/admin/jobs' ? 'active' : ''}`}>
                Kiểm duyệt tin
              </Link>
              <Link to="/admin/internships" onClick={onClose} className={`nav-link-item ${location.pathname.startsWith('/admin/internships') ? 'active' : ''}`}>
                Thực tập
              </Link>
              <Link to="/admin/categories" onClick={onClose} className={`nav-link-item ${location.pathname === '/admin/categories' ? 'active' : ''}`}>
                Quản lý ngành nghề
              </Link>
              <Link to="/admin/users" onClick={onClose} className={`nav-link-item ${location.pathname === '/admin/users' ? 'active' : ''}`}>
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
                  onClose();
                  onChangePassword();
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
                  onClose();
                  logout();
                }}
                style={{ width: '100%', borderRadius: 8 }}
              >
                Đăng xuất
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" onClick={onClose}>
                <Button style={{ width: '100%', borderRadius: 8 }}>Đăng nhập</Button>
              </Link>
              <Link to="/register" onClick={onClose}>
                <Button type="primary" style={{ width: '100%', borderRadius: 8, background: 'var(--pine)' }}>Đăng ký</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </Drawer>
  );
}
