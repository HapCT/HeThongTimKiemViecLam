import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Skeleton } from 'antd';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { internshipsPath } from '../utils/roles';
import { useRealtime } from '../context/RealtimeContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import StatusTag from '../components/ui/StatusTag';
import InternshipView from '../components/InternshipView';

// Chi tiết một kỳ thực tập cho doanh nghiệp, giảng viên và Khoa
export default function InternshipDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { notificationTick } = useRealtime();
  const [item, setItem] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setItem((await api.get(`/internships/${id}`)).data);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);
  useEffect(() => { load(); }, [load, notificationTick]);

  const back = <Link to={internshipsPath(user.role)}><Button>Về danh sách</Button></Link>;
  // Đổi sang kỳ khác từ chuông thông báo: chưa tải xong thì không hiện kỳ cũ
  const ready = item && String(item.id) === String(id);

  return (
    <div className="app-container">
      <PageHeader title={ready ? item.candidate_name : 'Kỳ thực tập'} actions={back} />
      {error && !ready && <EmptyState title="Không mở được kỳ thực tập" description={error} action={<Button onClick={load}>Thử lại</Button>} />}
      {!ready && !error && <Skeleton active paragraph={{ rows: 8 }} title={false} />}
      {ready && (item.start_date ? (
        <InternshipView key={item.id} item={item} role={user.role} onChanged={load} />
      ) : (
        <section className="panel">
          <h2 className="panel__title">{item.job_title}</h2>
          <StatusTag kind="internship" status={item.status} />
        </section>
      ))}
    </div>
  );
}
