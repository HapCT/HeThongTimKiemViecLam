import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Switch, Popconfirm, Skeleton, message } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import api from '../api/client';
import './JobAlertsPanel.css';

// Danh sách cảnh báo việc mới của sinh viên: bật/tắt, xoá; tạo mới ở trang Việc làm
export default function JobAlertsPanel() {
  const [alerts, setAlerts] = useState(null);
  const [max, setMax] = useState(5);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/job-alerts');
        if (cancelled) return;
        setAlerts(res.data || []);
        setMax(res.meta?.max || 5);
      } catch (err) {
        if (!cancelled) {
          setAlerts([]);
          message.error(err.message);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const toggle = async (alert, isActive) => {
    setAlerts((list) => list.map((a) => (a.id === alert.id ? { ...a, is_active: isActive } : a)));
    try {
      await api.patch(`/job-alerts/${alert.id}`, { is_active: isActive });
    } catch (err) {
      setAlerts((list) => list.map((a) => (a.id === alert.id ? { ...a, is_active: !isActive } : a)));
      message.error(err.message);
    }
  };

  const remove = async (alert) => {
    try {
      await api.delete(`/job-alerts/${alert.id}`);
      setAlerts((list) => list.filter((a) => a.id !== alert.id));
      message.success('Đã xoá cảnh báo');
    } catch (err) {
      message.error(err.message);
    }
  };

  return (
    <section className="panel job-alerts" aria-labelledby="job-alerts-title">
      <div className="job-alerts__head">
        <h2 id="job-alerts-title" className="panel__title">Cảnh báo việc mới</h2>
        {alerts && <span className="job-alerts__count">{alerts.length}/{max}</span>}
      </div>
      <p className="job-alerts__hint">
        Khi Khoa duyệt một tin khớp cảnh báo, bạn nhận thông báo trên web và qua email.
        Tạo cảnh báo bằng nút "Báo tôi khi có tin mới" ở <Link to="/jobs">trang Việc làm</Link> sau khi chọn bộ lọc.
      </p>

      {alerts === null ? (
        <Skeleton active paragraph={{ rows: 2 }} title={false} />
      ) : alerts.length === 0 ? (
        <p className="job-alerts__empty">Bạn chưa có cảnh báo nào.</p>
      ) : (
        <ul className="job-alerts__list">
          {alerts.map((alert) => (
            <li key={alert.id} className={alert.is_active ? '' : 'is-off'}>
              <div className="job-alerts__text">
                <strong>{alert.label}</strong>
                <span>{alert.hit_count ? `Đã báo ${alert.hit_count} tin` : 'Chưa có tin mới khớp'}</span>
              </div>
              <Switch
                checked={alert.is_active}
                onChange={(v) => toggle(alert, v)}
                aria-label={alert.is_active ? `Tắt cảnh báo ${alert.label}` : `Bật cảnh báo ${alert.label}`}
              />
              <Popconfirm
                title="Xoá cảnh báo này?"
                okText="Xoá"
                okButtonProps={{ danger: true }}
                cancelText="Giữ lại"
                onConfirm={() => remove(alert)}
              >
                <Button type="text" icon={<DeleteOutlined />} aria-label={`Xoá cảnh báo ${alert.label}`} />
              </Popconfirm>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
