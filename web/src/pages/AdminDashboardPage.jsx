import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table,
  Progress,
  Button,
  Alert,
  message
} from 'antd';
import {
  AuditOutlined,
  FileExcelOutlined
} from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import { statusText } from '../utils/statusLabels';
import './AdminDashboardPage.css';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchStats();
  }, []);

  async function fetchStats() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/stats/admin');
      if (res?.data) {
        setStats(res.data);
      }
    } catch (e) {
      console.error(e);
      const errMsg = e.message || 'Không thể tải số liệu thống kê quản trị';
      setError(errMsg);
      message.error(errMsg);
    } finally {
      setLoading(false);
    }
  }

  const summary = stats?.summary || {};

  const recentJobsColumns = [
    {
      title: 'Tiêu đề tin',
      dataIndex: 'title',
      key: 'title',
      render: (t, r) => (
        <div className="adash__cell-main">
          <div className="adash__strong">{t}</div>
          <div className="adash__sub">{r.company_name}</div>
        </div>
      )
    },
    {
      title: 'Địa điểm',
      dataIndex: 'location',
      key: 'location',
      render: (t) => <span className="adash__muted">{t}</span>
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (s) => <StatusTag kind="job" status={s} />
    }
  ];

  const recentAppsColumns = [
    {
      title: 'Ứng viên',
      dataIndex: 'candidate_name',
      key: 'candidate_name',
      render: (t) => <span className="adash__strong">{t}</span>
    },
    {
      title: 'Vị trí & công ty',
      key: 'job',
      render: (_, r) => (
        <div className="adash__cell-main">
          <div>{r.job_title}</div>
          <div className="adash__sub">{r.company_name}</div>
        </div>
      )
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (s) => <StatusTag kind="application" status={s} />
    }
  ];

  const handleExportReport = async () => {
    if (!stats) return;
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();

      const summaryData = [
        { 'Chỉ số thống kê': 'Tổng số sinh viên ứng viên', 'Số lượng': summary.total_candidates || 0 },
        { 'Chỉ số thống kê': 'Tổng số doanh nghiệp đối tác', 'Số lượng': summary.total_companies || 0 },
        { 'Chỉ số thống kê': 'Tổng số tin tuyển dụng', 'Số lượng': summary.total_jobs || 0 },
        { 'Chỉ số thống kê': 'Tin tuyển dụng chờ kiểm duyệt', 'Số lượng': summary.pending_jobs || 0 },
        { 'Chỉ số thống kê': 'Tổng lượt nộp hồ sơ ứng tuyển', 'Số lượng': summary.total_applications || 0 },
        { 'Chỉ số thống kê': 'Tổng buổi hẹn phỏng vấn', 'Số lượng': summary.total_interviews || 0 },
      ];
      const ws1 = XLSX.utils.json_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(wb, ws1, 'TongQuan');

      if (stats.jobsByCategory && stats.jobsByCategory.length > 0) {
        const catData = stats.jobsByCategory.map((c, i) => ({
          'STT': i + 1,
          'Lĩnh vực / Ngành nghề': c.category_name || 'Khác',
          'Số lượng việc làm': c.job_count
        }));
        const ws2 = XLSX.utils.json_to_sheet(catData);
        XLSX.utils.book_append_sheet(wb, ws2, 'ViecLamTheoNganh');
      }

      XLSX.writeFile(wb, `Bao_cao_thong_ke_UTEHY_${new Date().toISOString().slice(0, 10)}.xlsx`);
      message.success('Xuất file Excel báo cáo thống kê thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất file Excel:', err);
      message.error('Không thể xuất báo cáo Excel, vui lòng thử lại');
    }
  };

  return (
    <div className="adash">
      <div className="app-container">
        {error && !stats && (
          <Alert
            message="Không thể tải dữ liệu thống kê quản trị"
            description={error}
            type="error"
            showIcon
            action={
              <Button type="primary" size="small" onClick={fetchStats}>
                Thử lại
              </Button>
            }
            className="adash__alert"
          />
        )}

        <PageHeader
          title="Tổng quan hệ thống"
          description="Số liệu sinh viên, doanh nghiệp, tin tuyển dụng và hồ sơ ứng tuyển trên toàn hệ thống."
          actions={
            <>
              <Button icon={<FileExcelOutlined />} onClick={handleExportReport}>
                Xuất báo cáo Excel
              </Button>
              <Button onClick={() => navigate('/admin/users')}>
                Quản lý tài khoản
              </Button>
              <Button type="primary" icon={<AuditOutlined />} onClick={() => navigate('/admin/jobs')}>
                Duyệt tin ({summary.pending_jobs || 0} tin chờ)
              </Button>
            </>
          }
        />

        <div className="stat-grid adash__stats">
          <StatCard label="Sinh viên" value={summary.total_candidates || 0} loading={loading} />
          <StatCard label="Doanh nghiệp" value={summary.total_companies || 0} loading={loading} />
          <StatCard label="Tổng việc làm" value={summary.total_jobs || 0} loading={loading} />
          <StatCard
            label="Tin chờ duyệt"
            value={summary.pending_jobs || 0}
            hint={summary.pending_jobs ? 'Cần kiểm duyệt' : undefined}
            loading={loading}
          />
          <StatCard label="Lượt nộp đơn" value={summary.total_applications || 0} loading={loading} />
          <StatCard label="Lịch phỏng vấn" value={summary.total_interviews || 0} loading={loading} />
        </div>

        <div className="adash__grid">
          <section className="panel adash__panel">
            <h2 className="panel__title">Việc làm theo ngành nghề</h2>
            {stats?.jobsByCategory?.length ? (
              stats.jobsByCategory.map((item, idx) => {
                const total = summary.total_jobs || 1;
                const percent = Math.round((item.job_count / total) * 100);
                return (
                  <div key={idx} className="adash__bar">
                    <div className="adash__bar-head">
                      <span className="adash__bar-label">{item.category_name}</span>
                      <span className="adash__bar-value">{item.job_count} tin ({percent}%)</span>
                    </div>
                    <Progress percent={percent} strokeColor="var(--pine)" showInfo={false} />
                  </div>
                );
              })
            ) : (
              !loading && <p className="adash__empty">Chưa có tin tuyển dụng nào được phân ngành.</p>
            )}
          </section>

          <section className="panel adash__panel">
            <h2 className="panel__title">Hồ sơ ứng tuyển theo trạng thái</h2>
            {stats?.appsByStatus?.length ? (
              stats.appsByStatus.map((item, idx) => {
                const total = summary.total_applications || 1;
                const percent = Math.round((item.count / total) * 100);
                return (
                  <div key={idx} className="adash__bar">
                    <div className="adash__bar-head">
                      <span className="adash__bar-label">{statusText('application', item.status)}</span>
                      <span className="adash__bar-value">{item.count} hồ sơ ({percent}%)</span>
                    </div>
                    <Progress
                      percent={percent}
                      strokeColor={item.status === 'rejected' ? 'var(--brick)' : 'var(--pine)'}
                      showInfo={false}
                    />
                  </div>
                );
              })
            ) : (
              !loading && <p className="adash__empty">Chưa có hồ sơ ứng tuyển nào.</p>
            )}
          </section>

          <section className="panel adash__panel">
            <div className="adash__panel-head">
              <h2 className="panel__title">Tin tuyển dụng mới đăng</h2>
              <Button type="link" onClick={() => navigate('/admin/jobs')} className="adash__more">
                Xem tất cả
              </Button>
            </div>
            <Table
              columns={recentJobsColumns}
              dataSource={stats?.recentJobs || []}
              rowKey="id"
              loading={loading}
              pagination={false}
              size="small"
              scroll={{ x: 'max-content' }}
              locale={{
                emptyText: (
                  <EmptyState
                    title="Chưa có tin tuyển dụng nào"
                    description="Tin doanh nghiệp vừa đăng sẽ hiện ở đây để bạn kiểm duyệt."
                  />
                )
              }}
            />
          </section>

          <section className="panel adash__panel">
            <h2 className="panel__title">Đơn ứng tuyển mới nhất</h2>
            <Table
              columns={recentAppsColumns}
              dataSource={stats?.recentApplications || []}
              rowKey="id"
              loading={loading}
              pagination={false}
              size="small"
              scroll={{ x: 'max-content' }}
              locale={{
                emptyText: (
                  <EmptyState
                    title="Chưa có đơn ứng tuyển nào"
                    description="Khi sinh viên nộp hồ sơ, đơn mới nhất sẽ hiện ở đây."
                  />
                )
              }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
