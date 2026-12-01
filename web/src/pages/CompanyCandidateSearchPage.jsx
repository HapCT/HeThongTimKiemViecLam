import React, { useCallback, useEffect, useState } from 'react';
import {
  Avatar,
  Button,
  Form,
  Input,
  InputNumber,
  Pagination,
  Row,
  Col,
  Select,
  Spin,
  Typography,
  message
} from 'antd';
import { ReloadOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import './CompanyCandidateSearchPage.css';

const { Paragraph } = Typography;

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
    <div className="csearch">
      <div className="app-container">
        <PageHeader
          title="Tìm ứng viên"
          description="Xem hồ sơ công khai của sinh viên và xếp hạng theo mức phù hợp với tin tuyển dụng của bạn."
        />

        <section className="panel csearch__filters">
          <Form form={form} layout="vertical" onFinish={(values) => searchCandidates(values, 1)}>
            <Row gutter={[16, 0]}>
              <Col xs={24} md={12} xl={8}>
                <Form.Item name="q" label="Từ khoá">
                  <Input prefix={<SearchOutlined />} placeholder="Tên, kỹ năng, chuyên ngành..." allowClear />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={12} xl={5}>
                <Form.Item name="major" label="Chuyên ngành">
                  <Input placeholder="Ví dụ: Công nghệ thông tin" allowClear />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={12} xl={5}>
                <Form.Item name="university" label="Trường đại học">
                  <Input placeholder="Tên trường" allowClear />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={12} xl={6}>
                <Form.Item name="min_gpa" label="GPA tối thiểu">
                  <InputNumber min={0} max={4} step={0.1} className="csearch__full" placeholder="0–4" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={12} xl={8}>
                <Form.Item name="job_id" label="Xếp hạng theo tin">
                  <Select allowClear placeholder="Chọn tin tuyển dụng">
                    {jobs.map((job) => <Select.Option key={job.id} value={job.id}>{job.title}</Select.Option>)}
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} md={12} xl={16} className="csearch__actions">
                <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>Tìm ứng viên</Button>
                <Button icon={<ReloadOutlined />} onClick={handleReset}>Xoá bộ lọc</Button>
              </Col>
            </Row>
          </Form>
        </section>

        {loading ? (
          <div className="csearch__loading"><Spin size="large" /></div>
        ) : candidates.length === 0 ? (
          <EmptyState
            title="Không tìm thấy ứng viên phù hợp"
            description="Thử bỏ bớt điều kiện, hạ GPA tối thiểu hoặc dùng từ khoá ngắn hơn."
            action={<Button onClick={handleReset}>Xoá bộ lọc</Button>}
          />
        ) : (
          <>
            <p className="csearch__count">Tìm thấy {meta.total} ứng viên</p>
            <div className="csearch__grid">
              {candidates.map((candidate) => (
                <article className="csearch__card" key={candidate.id}>
                  <div className="csearch__card-head">
                    <Avatar size={48} src={candidate.avatar_url} icon={<UserOutlined />} className="csearch__avatar" />
                    <div className="csearch__card-titles">
                      <h3 className="csearch__name display">{candidate.full_name}</h3>
                      <div className="csearch__major">{candidate.major || 'Chưa cập nhật chuyên ngành'}</div>
                    </div>
                  </div>
                  <dl className="csearch__facts">
                    <div><dt>Trường</dt><dd>{candidate.university || 'Chưa cập nhật'}</dd></div>
                    <div><dt>GPA</dt><dd>{candidate.gpa ?? 'Chưa cập nhật'}</dd></div>
                    {candidate.graduation_year && <div><dt>Tốt nghiệp</dt><dd>{candidate.graduation_year}</dd></div>}
                  </dl>
                  <div className="csearch__tags">
                    <span className="csearch__score">Phù hợp {Number(candidate.match_score || 0).toFixed(1)} điểm</span>
                    {candidate.cv_id && <span className="csearch__badge">Đã có CV mặc định</span>}
                  </div>
                  <Paragraph ellipsis={{ rows: 3 }} className="csearch__bio">
                    {candidate.bio || 'Ứng viên chưa thêm phần giới thiệu.'}
                  </Paragraph>
                </article>
              ))}
            </div>
            <Pagination
              current={meta.page}
              pageSize={meta.limit}
              total={meta.total}
              showSizeChanger={false}
              onChange={(page) => searchCandidates(form.getFieldsValue(), page)}
              className="csearch__pagination"
            />
          </>
        )}
      </div>
    </div>
  );
}
