import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button, Skeleton, message } from 'antd';
import { VideoCameraOutlined, EnvironmentOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import CompanyMark from '../components/ui/CompanyMark';
import { statusText } from '../utils/statusLabels';
import './CandidateInterviewsPage.css';

// Tách giờ và ngày để giờ phỏng vấn là chữ to nhất trên thẻ
function splitDateTime(value) {
  const d = new Date(value);
  return {
    time: d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    weekday: d.toLocaleDateString('vi-VN', { weekday: 'long' }),
    date: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    isPast: d.getTime() < Date.now()
  };
}

export default function CandidateInterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);

  async function fetchInterviews() {
    setLoading(true);
    try {
      const res = await api.get('/interviews/candidate');
      if (res?.data) {
        setInterviews(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchInterviews();
  }, []);

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/interviews/${id}/status`, { status });
      message.success(`Đã cập nhật trạng thái phỏng vấn: ${statusText('interview', status)}`);
      fetchInterviews();
    } catch (err) {
      message.error(err.message);
    }
  };

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Lịch phỏng vấn"
          description="Giờ, ngày và nơi phỏng vấn doanh nghiệp đã hẹn. Xác nhận sớm để doanh nghiệp giữ lịch cho bạn."
        />

        {loading ? (
          <Skeleton active paragraph={{ rows: 8 }} title={false} />
        ) : interviews.length === 0 ? (
          <EmptyState
            title="Bạn chưa có lịch phỏng vấn nào"
            description="Khi doanh nghiệp mời phỏng vấn, lịch hẹn sẽ hiện ở đây. Nộp thêm hồ sơ để có thêm cơ hội."
            action={
              <Link to="/jobs">
                <Button type="primary">Tìm việc để ứng tuyển</Button>
              </Link>
            }
          />
        ) : (
          <div className="interviews-page__list">
            {interviews.map((item) => {
              const when = splitDateTime(item.scheduled_at);
              const isLink = item.location?.startsWith('http');
              const canAnswer = item.status === 'scheduled' && !when.isPast;
              const inactive = ['declined', 'cancelled', 'done'].includes(item.status);
              return (
                <article
                  key={item.id}
                  className={`interview-card${inactive || when.isPast ? ' is-dim' : ''}`}
                >
                  <div className="interview-card__when">
                    <span className="interview-card__time display">{when.time}</span>
                    <span className="interview-card__date">
                      <span className="interview-card__weekday">{when.weekday}</span>
                      <span>{when.date}</span>
                    </span>
                  </div>

                  <div className="interview-card__body">
                    <div className="interview-card__head">
                      <CompanyMark name={item.company_name} logoUrl={item.company_logo} size={40} />
                      <div className="interview-card__titles">
                        <h3 className="interview-card__job display">{item.job_title}</h3>
                        <span className="interview-card__company">{item.company_name}</span>
                      </div>
                      {item.status === 'scheduled' && when.isPast
                        ? <span className="status-tag status-tag--neutral">Đã qua giờ hẹn</span>
                        : <StatusTag kind="interview" status={item.status} />}
                    </div>

                    <div className="interview-card__place">
                      <span className="interview-card__format">
                        {item.format === 'online' ? <VideoCameraOutlined /> : <EnvironmentOutlined />}
                        {item.format === 'online' ? 'Trực tuyến (Google Meet)' : 'Trực tiếp tại trụ sở'}
                      </span>
                      {isLink ? (
                        <a
                          className="interview-card__location is-link"
                          href={item.location}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {item.location}
                        </a>
                      ) : (
                        <span className="interview-card__location">{item.location}</span>
                      )}
                    </div>

                    {item.note && (
                      <p className="interview-card__note">
                        <strong>Ghi chú:</strong> {item.note}
                      </p>
                    )}

                    {(isLink || canAnswer) && (
                      <div className="interview-card__actions">
                        {isLink && (
                          <Button
                            type="primary"
                            icon={<VideoCameraOutlined />}
                            href={item.location}
                            target="_blank"
                          >
                            Vào phòng phỏng vấn
                          </Button>
                        )}
                        {canAnswer && (
                          <>
                            <Button
                              type={isLink ? 'default' : 'primary'}
                              onClick={() => updateStatus(item.id, 'confirmed')}
                            >
                              Xác nhận tham gia
                            </Button>
                            <Button danger onClick={() => updateStatus(item.id, 'declined')}>
                              Từ chối lịch
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
