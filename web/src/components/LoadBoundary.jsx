import { Component } from 'react';
import { Button } from 'antd';
import { CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import EmptyState from './ui/EmptyState';
import './LoadBoundary.css';

const reload = () => window.location.reload();

// Một phần của trang không tải được (rớt mạng, web vừa có bản mới) thì chỉ phần đó báo lỗi, không trắng cả web.
// React giữ kết quả tải lỗi của lazy() nên cách thử lại chắc chắn là tải lại trang.
// resetKey đổi (chuyển trang) thì bỏ lỗi cũ và vẽ lại.
export default class LoadBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function PageFailed() {
  return (
    <div className="page">
      <div className="app-container">
        <div className="panel">
          <EmptyState
            title="Không mở được trang này"
            description="Có thể mạng vừa bị ngắt hoặc web vừa có bản mới. Tải lại trang để thử tiếp."
            action={<Button type="primary" icon={<ReloadOutlined />} onClick={reload}>Tải lại trang</Button>}
          />
        </div>
      </div>
    </div>
  );
}

// Báo lỗi gọn cho menu, thông báo, khung chat... Có onClose thì nổi ngay dưới đầu trang.
export function PartFailed({ onClose }) {
  return (
    <div className={`part-failed${onClose ? ' part-failed--floating' : ''}`} role="alert">
      <span className="part-failed__text">Không tải được phần này.</span>
      <Button icon={<ReloadOutlined />} onClick={reload}>Tải lại trang</Button>
      {onClose && <Button type="text" icon={<CloseOutlined />} aria-label="Đóng" onClick={onClose} />}
    </div>
  );
}
