import React, { useState, useEffect } from 'react';
import { Skeleton, Button, message } from 'antd';
import api from '../api/client';
import JobCard from '../components/JobCard';
import JobAlertsPanel from '../components/JobAlertsPanel';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import { useNavigate } from 'react-router-dom';
import './CandidateSavedJobsPage.css';

export default function CandidateSavedJobsPage() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  async function fetchSavedJobs() {
    setLoading(true);
    try {
      const res = await api.get('/saved-jobs');
      if (res?.data) {
        setJobs(res.data);
      }
    } catch (err) {
      console.error(err);
      message.error(err.message || 'Không thể tải danh sách việc làm đã lưu, vui lòng thử lại');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSavedJobs();
  }, []);

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="Việc làm đã lưu"
          description="Các tin bạn đã lưu để xem lại. Tin có ô hạn nộp tô vàng sắp đóng, nên nộp trước."
        />

        <JobAlertsPanel />

        {loading ? (
          <Skeleton active paragraph={{ rows: 8 }} title={false} />
        ) : jobs.length === 0 ? (
          <EmptyState
            title="Bạn chưa lưu tin nào"
            description="Bấm biểu tượng trái tim trên một tin tuyển dụng để lưu lại và xem sau ở đây."
            action={
              <Button type="primary" onClick={() => navigate('/jobs')}>
                Xem việc làm đang tuyển
              </Button>
            }
          />
        ) : (
          <>
            <p className="saved-jobs__count">{jobs.length} tin đã lưu</p>
            <div className="saved-jobs__grid">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} onSelect={(j) => navigate(`/jobs/${j.id}`)} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
