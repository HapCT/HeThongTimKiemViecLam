import React, { useCallback, useEffect, useState } from 'react';
import {
  Avatar,
  Button,
  Card,
  Empty,
  Form,
  Input,
  InputNumber,
  Pagination,
  Row,
  Col,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message
} from 'antd';
import { ReloadOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import api from '../api/client';

const { Title, Text, Paragraph } = Typography;

export default function CompanyCandidateSearchPage() {
  const [form] = Form.useForm();
  const [candidates, setCandidates] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, total_pages: 0 });
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);

  const searchCandidates = useCallback(async (values = {}, page = 1) => {
    setLoading(true);
    try {
      const params = { ...values, page, limit: 12 };
      Object.keys(params).forEach((key) => {
        if (params[key] === undefined || params[key] === null || params[key] === '') delete params[key];
      });
      const response = await api.get('/candidates/search', { params });
      setCandidates(response.data || []);
      setMeta(response.meta || { page, limit: 12, total: 0, total_pages: 0 });
    } catch (error) {
      message.error(error.message || 'Không thể tìm kiếm ứng viên');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.get('/jobs/company/my-jobs')
      .then((response) => setJobs(response.data || []))
      .catch(() => message.warning('Không thể tải danh sách tin tuyển dụng để matching'));
    searchCandidates();
  }, [searchCandidates]);

  const handleReset = () => {
    form.resetFields();
    searchCandidates({}, 1);
  };

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '32px 20px 64px' }}>
      <div style={{ marginBottom: 24 }}>
        <Title level={2} style={{ marginBottom: 6 }}>Tìm kiếm ứng viên</Title>
        <Text type="secondary">Khám phá hồ sơ công khai và tìm ứng viên phù hợp với vị trí tuyển dụng.</Text>
      </div>

      <Card style={{ marginBottom: 24 }}>
        <Form form={form} layout="vertical" onFinish={(values) => searchCandidates(values, 1)}>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={8}>
              <Form.Item name="q" label="Từ khóa">
                <Input prefix={<SearchOutlined />} placeholder="Tên, kỹ năng, chuyên ngành..." allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item name="major" label="Chuyên ngành">
                <Input placeholder="Ví dụ: Công nghệ thông tin" allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item name="university" label="Trường đại học">
                <Input placeholder="Tên trường" allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} md={3}>
              <Form.Item name="min_gpa" label="GPA tối thiểu">
                <InputNumber min={0} max={4} step={0.1} style={{ width: '100%' }} placeholder="0–4" />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item name="job_id" label="Xếp hạng theo tin">
                <Select allowClear placeholder="Chọn tin tuyển dụng">
                  {jobs.map((job) => <Select.Option key={job.id} value={job.id}>{job.title}</Select.Option>)}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} md={3} style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>Tìm</Button>
              <Button icon={<ReloadOutlined />} onClick={handleReset} aria-label="Xóa bộ lọc" />
            </Col>
          </Row>
        </Form>
      </Card>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 64 }}><Spin size="large" /></div>
      ) : candidates.length === 0 ? (
        <Card><Empty description="Không tìm thấy ứng viên phù hợp" /></Card>
      ) : (
        <>
          <div style={{ marginBottom: 16, color: '#64748b' }}>Tìm thấy {meta.total} ứng viên</div>
          <Row gutter={[16, 16]}>
            {candidates.map((candidate) => (
              <Col xs={24} md={12} lg={8} key={candidate.id}>
                <Card hoverable style={{ height: '100%' }}>
                  <Space align="start" size={12}>
                    <Avatar size={52} src={candidate.avatar_url} icon={<UserOutlined />} />
                    <div>
                      <Title level={4} style={{ margin: 0 }}>{candidate.full_name}</Title>
                      <Text type="secondary">{candidate.major || 'Chưa cập nhật chuyên ngành'}</Text>
                    </div>
                  </Space>
                  <div style={{ marginTop: 18 }}>
                    <div><Text strong>Trường: </Text>{candidate.university || 'Chưa cập nhật'}</div>
                    <div><Text strong>GPA: </Text>{candidate.gpa ?? 'Chưa cập nhật'}</div>
                    {candidate.graduation_year && <div><Text strong>Tốt nghiệp: </Text>{candidate.graduation_year}</div>}
                    {candidate.cv_id && <Tag color="blue" style={{ marginTop: 10 }}>Đã có CV mặc định</Tag>}
                    <Tag color="green" style={{ marginTop: 10 }}>Phù hợp: {Number(candidate.match_score || 0).toFixed(1)} điểm</Tag>
                    <Paragraph ellipsis={{ rows: 3 }} type="secondary" style={{ marginTop: 12, minHeight: 66 }}>
                      {candidate.bio || 'Ứng viên chưa thêm phần giới thiệu.'}
                    </Paragraph>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>
          <Pagination
            current={meta.page}
            pageSize={meta.limit}
            total={meta.total}
            showSizeChanger={false}
            onChange={(page) => searchCandidates(form.getFieldsValue(), page)}
            style={{ marginTop: 28, textAlign: 'center' }}
          />
        </>
      )}
    </div>
  );
}
