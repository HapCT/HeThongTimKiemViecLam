import React from 'react';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="page">
      <div className="app-container" style={{ maxWidth: 640 }}>
        <EmptyState
          title={<span className="display" style={{ fontSize: 28, fontWeight: 700 }}>Không tìm thấy trang</span>}
          description="Đường dẫn này không tồn tại hoặc đã được đổi. Về trang chủ để tìm việc, hoặc mở mục Việc làm trên thanh menu."
          action={
            <Button type="primary" size="large" onClick={() => navigate('/')}>
              Về trang chủ
            </Button>
          }
        />
      </div>
    </div>
  );
}
