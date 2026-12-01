import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Space,
  Modal,
  Input,
  message,
  Tabs
} from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  EyeOutlined
} from '@ant-design/icons';
import api from '../api/client';
import JobDetailModal from '../components/JobDetailModal';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import './AdminJobApprovalPage.css';

const { TextArea } = Input;

export default function AdminJobApprovalPage() {
  const [jobs, setJobs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(true);

  // Review modal
  const [selectedJob, setSelectedJob] = useState(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewing, setReviewing] = useState(false);

  // Detail preview modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  useEffect(() => {
    fetchJobs();
  }, [statusFilter]);

  async function fetchJobs() {
    setLoading(true);
    try {
      const res = await api.get(`/admin/jobs?status=${statusFilter}`);
      if (res?.data) {
        setJobs(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleApprove = async (job) => {
    try {
      await api.patch(`/admin/jobs/${job.id}/review`, { status: 'approved' });
      message.success(`Đã phê duyệt tin tuyển dụng: ${job.title}`);
      fetchJobs();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleRejectConfirm = async () => {
    if (!selectedJob) return;
    setReviewing(true);
    try {
      await api.patch(`/admin/jobs/${selectedJob.id}/review`, {
        status: 'rejected',
        reject_reason: rejectReason || 'Nội dung chưa đầy đủ tiêu chuẩn tuyển dụng'
      });
      message.success('Đã từ chối tin và gửi lý do tới doanh nghiệp');
      setRejectModalOpen(false);
      setRejectReason('');
      fetchJobs();
    } catch (err) {
      message.error(err.message);
    } finally {
      setReviewing(false);
    }
  };

  const columns = [
    {
      title: 'Tin tuyển dụng',
      key: 'title',
      render: (_, record) => (
        <div className="ajob__job">
          <div className="ajob__title">{record.title}</div>
          <div className="ajob__company">{record.company_name}</div>
          <div className="ajob__meta">
            {record.category_name} · {record.location}
          </div>
        </div>
      )
    },
    {
      title: 'Mức lương',
      key: 'salary',
      render: (_, record) => {
        let text = 'Thoả thuận';
        if (!record.salary_negotiable && record.salary_min && record.salary_max) {
          text = `${record.salary_min / 1000000} - ${record.salary_max / 1000000} tr`;
        }
        return <span className="ajob__nowrap">{text}</span>;
      }
    },
    {
      title: 'Ngày gửi duyệt',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (d) => <span className="ajob__date">{new Date(d).toLocaleDateString('vi-VN')}</span>
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status) => <StatusTag kind="job" status={status} />
    },
    {
      title: 'Kiểm duyệt',
      key: 'actions',
      render: (_, record) => (
        <Space size={6}>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedJob(record);
              setDetailModalOpen(true);
            }}
          >
            Xem tin
          </Button>

          {record.status === 'pending' && (
            <>
              <Button
                size="small"
                type="primary"
                icon={<CheckOutlined />}
                onClick={() => handleApprove(record)}
              >
                Duyệt
              </Button>
              <Button
                size="small"
                danger
                icon={<CloseOutlined />}
                onClick={() => {
                  setSelectedJob(record);
                  setRejectModalOpen(true);
                }}
              >
                Từ chối
              </Button>
            </>
          )}
        </Space>
      )
    }
  ];

  const emptyCopy = {
    pending: {
      title: 'Không còn tin nào chờ duyệt',
      description: 'Tin doanh nghiệp mới gửi sẽ hiện ở đây.'
    },
    approved: {
      title: 'Chưa có tin nào được duyệt',
      description: 'Duyệt tin ở thẻ "Chờ duyệt" để tin hiện lên trang việc làm.'
    },
    rejected: {
      title: 'Chưa từ chối tin nào',
      description: 'Tin bị từ chối kèm lý do sẽ hiện ở đây.'
    },
    all: {
      title: 'Chưa có tin tuyển dụng nào',
      description: 'Khi doanh nghiệp đăng tin, tin sẽ hiện ở đây để kiểm duyệt.'
    }
  }[statusFilter] || { title: 'Không có tin nào' };

  return (
    <div className="ajob">
      <div className="app-container">
        <PageHeader
          title="Kiểm duyệt tin tuyển dụng"
          description="Đảm bảo tin tuyển dụng đúng định hướng thực tập, minh bạch và an toàn cho sinh viên."
        />

        <section className="panel ajob__panel">
          <Tabs
            activeKey={statusFilter}
            onChange={setStatusFilter}
            items={[
              { key: 'pending', label: 'Chờ duyệt' },
              { key: 'approved', label: 'Đã duyệt' },
              { key: 'rejected', label: 'Đã từ chối' },
              { key: 'all', label: 'Tất cả tin' }
            ]}
          />

          <Table
            columns={columns}
            dataSource={jobs}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={{ pageSize: 8 }}
            scroll={{ x: 'max-content' }}
            locale={{ emptyText: <EmptyState title={emptyCopy.title} description={emptyCopy.description} /> }}
          />
        </section>
      </div>

      {/* Reject Reason Modal */}
      <Modal
        open={rejectModalOpen}
        title="Từ chối tin tuyển dụng"
        onCancel={() => setRejectModalOpen(false)}
        onOk={handleRejectConfirm}
        confirmLoading={reviewing}
        okText="Từ chối tin"
        cancelText="Huỷ"
        okButtonProps={{ danger: true }}
      >
        <p className="ajob__reject-target">
          Bạn đang từ chối tin: <strong>{selectedJob?.title}</strong>
        </p>
        <label className="ajob__reject-label" htmlFor="ajob-reject-reason">
          Lý do từ chối gửi tới doanh nghiệp
        </label>
        <TextArea
          id="ajob-reject-reason"
          rows={4}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="VD: Mô tả công việc chưa rõ ràng; Mức trợ cấp chưa phù hợp với quy định thực tập..."
        />
      </Modal>

      {/* Job Preview Modal */}
      <JobDetailModal
        visible={detailModalOpen}
        job={selectedJob}
        onClose={() => setDetailModalOpen(false)}
      />
    </div>
  );
}
