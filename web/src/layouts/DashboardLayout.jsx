import { NavLink, Outlet } from 'react-router-dom';
import { useRealtime } from '../context/RealtimeContext';
import './DashboardLayout.css';

// Khung trang cho doanh nghiệp, giảng viên và admin: menu bên trái (máy tính), nội dung bên phải.
// Trên điện thoại menu ẩn đi, dùng menu trong Navbar.
const MENUS = {
  company: {
    title: 'Doanh nghiệp',
    items: [
      { to: '/company/dashboard', label: 'Tin tuyển dụng' },
      { to: '/company/applicants', label: 'Hồ sơ ứng tuyển' },
      { to: '/company/candidates', label: 'Tìm ứng viên' },
      { to: '/company/interviews', label: 'Lịch phỏng vấn' },
      { to: '/company/internships', label: 'Theo dõi thực tập' },
      { to: '/company/messages', label: 'Tin nhắn', badge: 'messages' },
      { to: '/company/profile', label: 'Hồ sơ doanh nghiệp' }
    ]
  },
  lecturer: {
    title: 'Giảng viên',
    items: [{ to: '/lecturer/internships', label: 'Sinh viên hướng dẫn' }]
  },
  admin: {
    title: 'Quản trị',
    items: [
      { to: '/admin/dashboard', label: 'Tổng quan' },
      { to: '/admin/jobs', label: 'Duyệt tin' },
      { to: '/admin/internships', label: 'Theo dõi thực tập' },
      { to: '/admin/users', label: 'Người dùng' },
      { to: '/admin/categories', label: 'Ngành nghề' }
    ]
  }
};

export default function DashboardLayout({ area }) {
  const menu = MENUS[area];
  const { unreadMessages } = useRealtime();
  return (
    <div className="dash">
      <aside className="dash__side" aria-label={`Menu ${menu.title.toLowerCase()}`}>
        <p className="dash__side-title">{menu.title}</p>
        <nav>
          {menu.items.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `dash__link${isActive ? ' is-active' : ''}`}>
              {item.label}
              {item.badge === 'messages' && unreadMessages > 0 && (
                <span className="dash__badge" aria-label={`${unreadMessages} tin chưa đọc`}>{unreadMessages}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="dash__main">
        <Outlet />
      </div>
    </div>
  );
}
