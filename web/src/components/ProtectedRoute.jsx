import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, Spin, Space } from 'antd';
import EmptyState from './ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../utils/roles';

export default function ProtectedRoute({ allowedRoles = [], children }) {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <Spin size="large" tip="Đang kiểm tra quyền truy cập..." />
      </div>
    );
  }

  // Not logged in -> Redirect to /login
  if (!isAuthenticated) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  // Check role authorization
  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    const current = ROLES[user?.role];
    const currentLabel = current?.label || String(user?.role);
    const requiredLabels = allowedRoles.map(r => ROLES[r]?.label || r).join(' hoặc ');

    return (
      <div className="page"><div className="app-container" style={{ maxWidth: 640 }}>
        <EmptyState
          title={`Trang này chỉ dành cho ${requiredLabels.toLowerCase()}`}
          description={`Bạn đang đăng nhập bằng tài khoản ${currentLabel.toLowerCase()}. Chuyển sang trang của bạn, hoặc đăng xuất rồi đăng nhập bằng tài khoản khác.`}
          action={
            <Space size="middle" wrap>
              {current && (
                <Button type="primary" onClick={() => navigate(current.home)}>
                  {current.homeText}
                </Button>
              )}
              <Button onClick={() => navigate('/')}>
                Về trang chủ
              </Button>
              <Button danger onClick={logout}>
                Đăng xuất
              </Button>
            </Space>
          }
        />
      </div></div>
    );
  }

  return children;
}
