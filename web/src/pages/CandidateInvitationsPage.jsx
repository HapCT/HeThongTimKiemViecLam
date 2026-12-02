import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Popconfirm, Skeleton, message } from 'antd';
import { EnvironmentOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import CompanyMark from '../components/ui/CompanyMark';
import StatusTag from '../components/ui/StatusTag';
import './CandidateInvitationsPage.css';

const formatDate = (value) => new Date(value).toLocaleDateString('vi-VN');

// Lời mời ứng tuyển từ doanh nghiệp + các công ty sinh viên đang quan tâm
export default function CandidateInvitationsPage() {
  const navigate = useNavigate();
  const [invitations, setInvitations] = useState([]);
  const [following, setFollowing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const [inv, fol] = await Promise.all([api.get('/invitations'), api.get('/companies/following')]);
      setInvitations(inv.data || []);
      setFollowing(fol.data || []);
    } catch (err) {
      message.error(err.message || 'Không tải được lời mời');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decline = async (invite) => {
    setBusyId(invite.id);
    try {
      await api.patch(`/invitations/${invite.id}`, { status: 'declined' });
      message.success('Đã từ chối lời mời');
      await load();
    } catch (err) {
      message.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const unfollow = async (company) => {
    try {
      await api.delete(`/companies/${company.id}/follow`);
      setFollowing((list) => list.filter((c) => c.id !== company.id));
    } catch (err) {
      message.error(err.message);
    }
  };

  const pending = invitations.filter((i) => i.status === 'pending');
  const answered = invitations.filter((i) => i.status !== 'pending');

  const renderInvite = (invite) => {
    const isPending = invite.status === 'pending';
    return (
      <article key={invite.id} className={`invite-card${isPending ? '' : ' is-dim'}`}>
        <div className="invite-card__head">
          <CompanyMark name={invite.company_name} logoUrl={invite.company_logo} size={44} />
          <div className="invite-card__titles">
            <Link to={`/jobs/${invite.job_id}`} className="invite-card__job display">{invite.job_title}</Link>
            <Link to={`/companies/${invite.company_id}`} className="invite-card__company">{invite.company_name}</Link>
          </div>
          {!isPending && <StatusTag kind="invitation" status={invite.status} />}
        </div>
        {invite.message && <p className="invite-card__message">“{invite.message}”</p>}
        <p className="invite-card__meta">
          {invite.location && <span><EnvironmentOutlined /> {invite.location}</span>}
          <span>Mời ngày {formatDate(invite.created_at)}</span>
          {invite.deadline && <span>Hạn nộp {formatDate(invite.deadline)}</span>}
        </p>
        {isPending && (
          <div className="invite-card__actions">
            {invite.job_open ? (
              <Button type="primary" onClick={() => navigate(`/jobs/${invite.job_id}?apply=1`)}>
                Xem tin và ứng tuyển
              </Button>
            ) : (
              <span className="invite-card__closed">Tin đã đóng nhận hồ sơ</span>
            )}
            <Popconfirm
              title="Từ chối lời mời này?"
              description="Doanh nghiệp sẽ được báo là bạn không quan tâm vị trí này."
              okText="Từ chối"
              cancelText="Để sau"
              onConfirm={() => decline(invite)}
            >
              <Button loading={busyId === invite.id}>Từ chối</Button>
            </Popconfirm>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Lời mời & công ty quan tâm"
          description="Doanh nghiệp thấy hồ sơ công khai của bạn có thể mời bạn ứng tuyển. Bạn chọn nộp đơn hay từ chối; email và CV chỉ gửi đi khi bạn nộp đơn."
        />

        {loading ? (
          <Skeleton active paragraph={{ rows: 8 }} title={false} />
        ) : (
          <>
            <section className="invites-section">
              <h2 className="invites-section__title display">Lời mời đang chờ bạn ({pending.length})</h2>
              {pending.length === 0 ? (
                <EmptyState
                  title="Chưa có lời mời nào đang chờ"
                  description='Điền đủ hồ sơ và bấm "Quan tâm" ở trang công ty để doanh nghiệp dễ tìm thấy bạn.'
                  action={<Link to="/candidate/profile"><Button>Cập nhật hồ sơ</Button></Link>}
                />
              ) : (
                <div className="invites-grid">{pending.map(renderInvite)}</div>
              )}
            </section>

            {answered.length > 0 && (
              <section className="invites-section">
                <h2 className="invites-section__title display">Đã trả lời</h2>
                <div className="invites-grid">{answered.map(renderInvite)}</div>
              </section>
            )}

            <section className="invites-section">
              <h2 className="invites-section__title display">Công ty bạn quan tâm ({following.length})</h2>
              {following.length === 0 ? (
                <p className="invites-section__empty">
                  Bạn chưa quan tâm công ty nào. Vào <Link to="/companies">danh sách doanh nghiệp</Link> và bấm "Quan tâm" để nhận tin mới của họ.
                </p>
              ) : (
                <ul className="follow-list">
                  {following.map((company) => (
                    <li key={company.id}>
                      <Link to={`/companies/${company.id}`} className="follow-list__link">
                        <CompanyMark name={company.name} logoUrl={company.logo_url} size={40} />
                        <span className="follow-list__text">
                          <strong>{company.name}</strong>
                          <span>{company.active_jobs_count} tin đang tuyển</span>
                        </span>
                      </Link>
                      <Button size="small" type="text" onClick={() => unfollow(company)}>Bỏ quan tâm</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
