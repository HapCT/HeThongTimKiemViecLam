import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Modal, Descriptions, Pagination, Skeleton, message } from 'antd';
import { CalendarOutlined, FileTextOutlined, MessageOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import StatCard from '../components/ui/StatCard';
import EmptyState from '../components/ui/EmptyState';
import CompanyMark from '../components/ui/CompanyMark';
import { openConversation } from '../utils/chat';
import './CandidateApplicationsPage.css';

const PAGE_SIZE = 8;

// Tiến trình một hồ sơ, suy ra từ trường status (và có lịch phỏng vấn hay chưa).
// done: đã qua, current: đang ở bước này, skipped: hồ sơ đi tắt qua bước này, todo: chưa tới
function buildProgress(app) {
  const s = app.status;
  const finished = s === 'accepted' || s === 'rejected';
  const hadInterview = Boolean(app.interview_id) || s === 'interview';
  const reached = { submitted: 0, viewed: 1, interview: 2, accepted: 3, rejected: 3 }[s] ?? 0;

  const step = (index, label, key) => {
    let state = 'todo';
    if (index < reached) state = 'done';
    if (index === reached) state = finished ? (s === 'rejected' ? 'bad' : 'good') : 'current';
    if (key === 'interview' && finished && !hadInterview) state = 'skipped';
    return { key, label, state };
  };

  return [
    step(0, 'Đã nộp', 'submitted'),
    step(1, 'Đã xem', 'viewed'),
    step(2, 'Phỏng vấn', 'interview'),
    step(3, s === 'accepted' ? 'Trúng tuyển' : s === 'rejected' ? 'Từ chối' : 'Kết quả', 'result')
  ];
}

function ApplicationProgress({ app }) {
  const steps = buildProgress(app);
  return (
    <ol className="app-progress" aria-label="Tiến trình hồ sơ">
      {steps.map((st) => (
        <li key={st.key} className={`app-progress__step is-${st.state}`}>
          <span className="app-progress__dot" aria-hidden="true" />
          <span className="app-progress__label">{st.label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function CandidateApplicationsPage() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState(null);
  const [page, setPage] = useState(1);

  async function fetchApplications() {
    setLoading(true);
    try {
      const res = await api.get('/applications/my-applications');
      if (res?.data) {
        setApplications(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchApplications();
  }, []);

  const handleUpdateInterviewStatus = async (interviewId, status) => {
    try {
      await api.patch(`/interviews/${interviewId}/status`, { status });
      message.success(
        status === 'confirmed'
          ? 'Đã xác nhận tham gia phỏng vấn thành công!'
          : 'Đã từ chối tham gia phỏng vấn'
      );
      setSelectedApp(null);
      fetchApplications();
    } catch (err) {
      message.error(err.message || 'Lỗi khi cập nhật trạng thái phỏng vấn');
    }
  };

  const countBy = (...statuses) => applications.filter((a) => statuses.includes(a.status)).length;
  const lastPage = Math.max(1, Math.ceil(applications.length / PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const pageItems = applications.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Hồ sơ đã nộp"
          description="Theo dõi từng hồ sơ từ lúc nộp đến khi có kết quả, và trả lời lời mời phỏng vấn của doanh nghiệp."
        />

        {!loading && applications.length > 0 && (
          <div className="stat-grid">
            <StatCard label="Hồ sơ đã nộp" value={applications.length} />
            <StatCard label="Đang chờ phản hồi" value={countBy('submitted', 'viewed')} />
            <StatCard label="Mời phỏng vấn" value={countBy('interview')} />
            <StatCard label="Trúng tuyển" value={countBy('accepted')} />
          </div>
        )}

        {loading ? (
          <Skeleton active paragraph={{ rows: 8 }} title={false} />
        ) : applications.length === 0 ? (
          <EmptyState
            title="Bạn chưa nộp hồ sơ nào"
            description="Chọn một tin tuyển dụng phù hợp và nộp CV. Tiến trình xét duyệt sẽ hiện ở đây."
            action={
              <Link to="/jobs">
                <Button type="primary">Tìm việc để ứng tuyển</Button>
              </Link>
            }
          />
        ) : (
          <>
            <ul className="apps-list">
              {pageItems.map((record) => (
                <li key={record.id} className="app-row">
                  <div className="app-row__main">
                    <CompanyMark name={record.company_name} logoUrl={record.company_logo} size={44} />
                    <div className="app-row__text">
                      <h3 className="app-row__title display">{record.job_title}</h3>
                      <span className="app-row__company">{record.company_name}</span>
                      <span className="app-row__meta">
                        <span><FileTextOutlined /> {record.cv_title}</span>
                        <span>Nộp lúc {new Date(record.applied_at).toLocaleString('vi-VN')}</span>
                      </span>
                    </div>
                    <StatusTag kind="application" status={record.status} />
                  </div>

                  <ApplicationProgress app={record} />

                  {record.interview_time && (
                    <p className="app-row__interview">
                      <CalendarOutlined /> Lịch phỏng vấn:{' '}
                      <strong>{new Date(record.interview_time).toLocaleString('vi-VN')}</strong>
                    </p>
                  )}

                  <div className="app-row__actions">
                    {record.interview_id && record.interview_status === 'scheduled' && (
                      <>
                        <Button
                          type="primary"
                          onClick={() => handleUpdateInterviewStatus(record.interview_id, 'confirmed')}
                        >
                          Xác nhận phỏng vấn
                        </Button>
                        <Button
                          danger
                          onClick={() => handleUpdateInterviewStatus(record.interview_id, 'declined')}
                        >
                          Từ chối phỏng vấn
                        </Button>
                      </>
                    )}
                    {record.interview_status === 'confirmed' && (
                      <StatusTag kind="interview" status="confirmed" />
                    )}
                    {record.interview_status === 'declined' && (
                      <StatusTag kind="interview" status="declined">Bạn đã từ chối phỏng vấn</StatusTag>
                    )}
                    {record.internship_id && (
                      <Button type={record.internship_status === 'pending' ? 'primary' : 'default'} onClick={() => navigate('/candidate/internship')}>
                        {record.internship_status === 'pending' ? 'Trả lời nhận thực tập' : 'Xem kỳ thực tập'}
                      </Button>
                    )}
                    <Button
                      icon={<MessageOutlined />}
                      onClick={() => openConversation(record.id, 'candidate', navigate).catch((err) => message.error(err.message))}
                    >
                      Nhắn tin
                    </Button>
                    <Button className="app-row__detail" onClick={() => setSelectedApp(record)}>
                      Xem chi tiết
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            {applications.length > PAGE_SIZE && (
              <Pagination
                className="apps-list__pagination"
                current={currentPage}
                pageSize={PAGE_SIZE}
                total={applications.length}
                onChange={setPage}
                showSizeChanger={false}
              />
            )}
          </>
        )}
      </div>

      {/* Chi tiết hồ sơ */}
      <Modal
        open={Boolean(selectedApp)}
        title={<span className="display">Chi tiết hồ sơ ứng tuyển</span>}
        onCancel={() => setSelectedApp(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedApp(null)}>
            Đóng
          </Button>
        ]}
        width={650}
      >
        {selectedApp && (
          <div className="app-detail">
            <ApplicationProgress app={selectedApp} />

            <Descriptions bordered column={1} size="small" className="app-detail__desc">
              <Descriptions.Item label="Công việc">{selectedApp.job_title}</Descriptions.Item>
              <Descriptions.Item label="Công ty">{selectedApp.company_name}</Descriptions.Item>
              <Descriptions.Item label="CV ứng tuyển">{selectedApp.cv_title}</Descriptions.Item>
              <Descriptions.Item label="Ngày nộp">
                {new Date(selectedApp.applied_at).toLocaleString('vi-VN')}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <StatusTag kind="application" status={selectedApp.status} />
              </Descriptions.Item>
              <Descriptions.Item label="Lời nhắn ứng viên">
                {selectedApp.cover_letter || 'Không có'}
              </Descriptions.Item>
              {selectedApp.note && (
                <Descriptions.Item label="Ghi chú từ công ty">
                  <span className="app-detail__note">{selectedApp.note}</span>
                </Descriptions.Item>
              )}
            </Descriptions>

            {/* Lịch phỏng vấn nếu đã được xếp */}
            {selectedApp.interview_time && (
              <section className="app-detail__interview">
                <h4 className="app-detail__interview-title display">
                  <CalendarOutlined /> Lịch phỏng vấn đã được xếp
                </h4>
                <p className="app-detail__when">
                  {new Date(selectedApp.interview_time).toLocaleString('vi-VN')}
                </p>
                <dl className="app-detail__facts">
                  <dt>Hình thức</dt>
                  <dd>
                    {selectedApp.interview_format === 'online' ? 'Trực tuyến (Google Meet)' : 'Trực tiếp tại văn phòng'}
                  </dd>
                  <dt>Địa điểm / Link họp</dt>
                  <dd>
                    {selectedApp.interview_location?.startsWith('http') ? (
                      <a href={selectedApp.interview_location} target="_blank" rel="noreferrer" className="app-detail__link">
                        {selectedApp.interview_location}
                      </a>
                    ) : (
                      selectedApp.interview_location
                    )}
                  </dd>
                  {selectedApp.interview_note && (
                    <>
                      <dt>Ghi chú</dt>
                      <dd>{selectedApp.interview_note}</dd>
                    </>
                  )}
                </dl>

                {selectedApp.interview_status === 'scheduled' && (
                  <div className="app-detail__actions">
                    <Button
                      type="primary"
                      onClick={() => handleUpdateInterviewStatus(selectedApp.interview_id, 'confirmed')}
                    >
                      Xác nhận tham gia phỏng vấn
                    </Button>
                    <Button
                      danger
                      onClick={() => handleUpdateInterviewStatus(selectedApp.interview_id, 'declined')}
                    >
                      Từ chối phỏng vấn
                    </Button>
                  </div>
                )}

                {selectedApp.interview_status === 'confirmed' && (
                  <div className="app-detail__answer">
                    <StatusTag kind="interview" status="confirmed">
                      Bạn đã xác nhận tham gia buổi phỏng vấn này
                    </StatusTag>
                  </div>
                )}

                {selectedApp.interview_status === 'declined' && (
                  <div className="app-detail__answer">
                    <StatusTag kind="interview" status="declined">
                      Bạn đã từ chối buổi phỏng vấn này
                    </StatusTag>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
