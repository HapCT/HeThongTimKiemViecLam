import React, { useState, useEffect } from 'react';
import {
  Table,
  Select,
  message,
  Avatar
} from 'antd';
import {
  UserOutlined
} from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import { statusText } from '../utils/statusLabels';
import './CompanyInterviewsPage.css';

const { Option } = Select;

export default function CompanyInterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);

  async function fetchInterviews() {
    setLoading(true);
    try {
      const res = await api.get('/interviews/company');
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
      message.success('Đã cập nhật trạng thái phỏng vấn');
      fetchInterviews();
    } catch (err) {
      message.error(err.message);
    }
  };

  const columns = [
    {
      title: 'Ứng viên',
      key: 'candidate',
      render: (_, record) => (
        <div className="cint__candidate">
          <Avatar src={record.candidate_avatar} icon={<UserOutlined />} className="cint__avatar" />
          <div className="cint__candidate-text">
            <div className="cint__name">{record.candidate_name}</div>
            <div className="cint__meta">{record.candidate_phone}</div>
          </div>
        </div>
      )
    },
    {
      title: 'Vị trí phỏng vấn',
      dataIndex: 'job_title',
      key: 'job_title',
      render: (t) => <span className="cint__job">{t}</span>
    },
    {
      title: 'Thời gian',
      dataIndex: 'scheduled_at',
      key: 'scheduled_at',
      render: (d) => <span className="cint__time">{new Date(d).toLocaleString('vi-VN')}</span>
    },
    {
      title: 'Hình thức',
      key: 'location',
      render: (_, record) => (
        <div className="cint__place">
          <span className="cint__format">{record.format === 'online' ? 'Google Meet' : 'Trực tiếp'}</span>
          {record.location?.startsWith('http') ? (
            <a href={record.location} target="_blank" rel="noreferrer" className="cint__link">
              Vào phòng họp
            </a>
          ) : (
            <span className="cint__address">{record.location}</span>
          )}
        </div>
      )
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status, record) => (
        <div className="cint__status">
          <StatusTag kind="interview" status={status} />
          <Select
            size="small"
            value={status}
            onChange={(newStatus) => updateStatus(record.id, newStatus)}
            className="cint__status-select"
            aria-label="Đổi trạng thái phỏng vấn"
          >
            <Option value="scheduled">{statusText('interview', 'scheduled')}</Option>
            {/* Chỉ sinh viên xác nhận hoặc từ chối được lịch */}
            <Option value="confirmed" disabled>{statusText('interview', 'confirmed')}</Option>
            <Option value="declined" disabled>{statusText('interview', 'declined')}</Option>
            <Option value="done">{statusText('interview', 'done')}</Option>
            <Option value="cancelled">{statusText('interview', 'cancelled')}</Option>
          </Select>
        </div>
      )
    }
  ];

  return (
    <div className="cint">
      <div className="app-container">
        <PageHeader
          title="Lịch phỏng vấn"
          description="Theo dõi các buổi phỏng vấn trực tuyến và trực tiếp với sinh viên, cập nhật kết quả sau mỗi buổi."
        />

        <section className="panel cint__panel">
          <Table
            columns={columns}
            dataSource={interviews}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={{ pageSize: 8 }}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: (
                <EmptyState
                  title="Chưa có lịch phỏng vấn nào"
                  description="Vào trang Hồ sơ ứng viên và bấm Hẹn PV để xếp lịch với sinh viên."
                />
              )
            }}
          />
        </section>
      </div>
    </div>
  );
}
