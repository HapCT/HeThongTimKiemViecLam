import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Row,
  Col,
  Table,
  Button,
  Typography,
  Modal,
  Form,
  Input,
  Select,
  InputNumber,
  DatePicker,
  Checkbox,
  message,
  Space,
  Popconfirm,
  Divider
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  TeamOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import CompanyTrends from '../components/charts/CompanyTrends';
import StatCard from '../components/ui/StatCard';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import DeadlineStamp from '../components/ui/DeadlineStamp';
import './CompanyDashboardPage.css';

const { Text } = Typography;
const { TextArea } = Input;
const { Option } = Select;

// Gợi ý sẵn khi nhập kỹ năng; doanh nghiệp gõ tên khác vẫn được
const SKILL_SUGGESTIONS = [
  'JavaScript', 'TypeScript', 'React', 'Node.js', 'HTML/CSS', 'Java', 'Spring Boot', 'Python', 'C#', 'C/C++', 'PHP',
  'SQL', 'MySQL', 'Git', 'Docker', 'Linux', 'React Native', 'Flutter', 'Figma', 'UI/UX', 'Photoshop',
  'Kiểm thử phần mềm', 'Phân tích nghiệp vụ', 'Excel', 'Viết nội dung', 'Tiếng Anh', 'Giao tiếp'
];
const MAX_SKILLS = 8;

export default function CompanyDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [stats, setStats] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal create/edit job
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [openingId, setOpeningId] = useState(null); // tin đang tải nội dung để sửa
  const editRequest = useRef(0); // chỉ mở form theo lần bấm cuối cùng
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const isInternship = Form.useWatch('job_type', form) === 'internship';

  // Quick add new category
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  useEffect(() => {
    fetchData();
    if (searchParams.get('action') === 'new') {
      openCreateModal();
    }
  }, [searchParams]);

  async function fetchData() {
    setLoading(true);
    try {
      const [statsRes, jobsRes, catsRes] = await Promise.all([
        api.get('/stats/company'),
        api.get('/jobs/company/my-jobs'),
        api.get('/categories')
      ]);

      if (statsRes?.data) setStats(statsRes.data);
      if (jobsRes?.data) setJobs(jobsRes.data);
      if (catsRes?.data) setCategories(catsRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleAddNewCategory = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newCategoryName || !newCategoryName.trim()) {
      message.warning('Vui lòng nhập tên ngành nghề mới');
      return;
    }
    setAddingCategory(true);
    try {
      const res = await api.post('/categories', { name: newCategoryName.trim() });
      if (res?.data?.data) {
        const addedCat = res.data.data;
        const exists = categories.some((c) => c.id === addedCat.id);
        if (!exists) {
          setCategories((prev) => [...prev, addedCat]);
        }
        form.setFieldValue('category_id', addedCat.id);
        message.success(
          res.data.alreadyExists
            ? 'Ngành nghề này đã có sẵn và đã được chọn tự động!'
            : 'Đã thêm và chọn ngành nghề mới thành công!'
        );
        setNewCategoryName('');
      }
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Không thể thêm ngành nghề mới');
    } finally {
      setAddingCategory(false);
    }
  };

  function openCreateModal() {
    editRequest.current += 1; // bỏ tin đang chờ mở để sửa, kẻo nó đè lên form mới
    setOpeningId(null);
    setEditingJob(null);
    form.resetFields();
    form.setFieldsValue({
      job_type: 'internship',
      location: 'Hà Nội',
      quantity: 3,
      salary_min: 5000000,
      salary_max: 9000000,
      deadline: dayjs().add(30, 'day'),
      status: 'approved'
    });
    setJobModalOpen(true);
  }

  const openEditModal = async (record) => {
    // Danh sách không kèm nội dung dài; không tải được thì không mở form, kẻo lưu đè nội dung trống
    const request = ++editRequest.current;
    setOpeningId(record.id);
    let job;
    try {
      job = (await api.get(`/jobs/${record.id}`)).data;
    } catch (err) {
      if (request === editRequest.current) {
        setOpeningId(null);
        message.error(err.message || 'Không tải được nội dung tin');
      }
      return;
    }
    if (request !== editRequest.current) return;
    setOpeningId(null);
    setEditingJob(job);
    form.setFieldsValue({
      title: job.title,
      category_id: job.category_id,
      job_type: job.job_type,
      location: job.location,
      salary_min: job.salary_min,
      salary_max: job.salary_max,
      salary_negotiable: Boolean(job.salary_negotiable),
      quantity: job.quantity,
      deadline: job.deadline ? dayjs(job.deadline) : null,
      description: job.description,
      requirements: job.requirements,
      benefits: job.benefits,
      duration_months: job.duration_months,
      sessions_per_week: job.sessions_per_week,
      start_date: job.start_date ? dayjs(job.start_date) : null,
      supports_report: Boolean(job.supports_report),
      skills: job.skills || [],
      status: job.status
    });
    setJobModalOpen(true);
  };

  const handleSubmitJob = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        deadline: values.deadline ? values.deadline.format('YYYY-MM-DD') : null,
        start_date: values.start_date ? values.start_date.format('YYYY-MM-DD') : null
      };

      if (editingJob) {
        await api.put(`/jobs/${editingJob.id}`, payload);
        message.success('Cập nhật tin tuyển dụng thành công');
      } else {
        await api.post('/jobs', payload);
        message.success('Đăng tin tuyển dụng mới thành công');
      }

      setJobModalOpen(false);
      fetchData();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleJobStatus = async (job) => {
    // Mở lại thì tin chờ Khoa duyệt, vì tin đã đóng vẫn sửa được nội dung
    const reopening = job.status === 'closed';
    const nextStatus = reopening ? 'pending' : 'closed';
    try {
      await api.patch(`/jobs/${job.id}/status`, { status: nextStatus });
      message.success(reopening ? 'Đã mở lại tin. Tin sẽ hiện với sinh viên sau khi Khoa duyệt.' : 'Đã đóng tin');
      fetchData();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleDeleteJob = async (id) => {
    try {
      await api.delete(`/jobs/${id}`);
      message.success('Đã xoá tin tuyển dụng');
      fetchData();
    } catch (err) {
      message.error(err.message);
    }
  };

  const columns = [
    {
      title: 'Tin tuyển dụng',
      dataIndex: 'title',
      key: 'title',
      render: (text, record) => (
        <div className="cdash__job">
          <div className="cdash__job-title">{text}</div>
          <div className="cdash__job-meta">
            {record.category_name} · {record.location}
          </div>
        </div>
      )
    },
    {
      title: 'Hạn nộp',
      dataIndex: 'deadline',
      key: 'deadline',
      render: (d) => <DeadlineStamp deadline={d} size="sm" />
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status, record) => (
        <div>
          <StatusTag kind="job" status={status} />
          {status === 'rejected' && record.reject_reason && (
            <div className="cdash__reject-reason">Lý do: {record.reject_reason}</div>
          )}
        </div>
      )
    },
    {
      title: 'Lượt xem',
      dataIndex: 'view_count',
      key: 'view_count',
      render: (v) => <span className="cdash__num">{v || 0}</span>
    },
    {
      title: 'Ứng viên',
      key: 'applicants',
      render: (_, record) => (
        <Button
          type="link"
          icon={<TeamOutlined />}
          onClick={() => navigate(`/company/applicants?job_id=${record.id}`)}
          className="cdash__applicants-link"
        >
          {record.applicant_count || 0} ứng viên
        </Button>
      )
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => (
        <Space size={6}>
          <Button
            size="small"
            icon={<EditOutlined />}
            loading={openingId === record.id}
            onClick={() => openEditModal(record)}
            aria-label="Sửa tin"
          />
          <Button size="small" onClick={() => handleToggleJobStatus(record)}>
            {record.status === 'closed' ? 'Mở lại' : 'Đóng tin'}
          </Button>
          <Popconfirm
            title="Xoá tin này?"
            onConfirm={() => handleDeleteJob(record.id)}
            okText="Xoá tin"
            cancelText="Huỷ"
          >
            <Button size="small" danger icon={<DeleteOutlined />} aria-label="Xoá tin" />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="cdash">
      <div className="app-container">
        <PageHeader
          title="Tin tuyển dụng"
          description={`Quản lý tin đăng và hồ sơ ứng viên của ${user?.company_name || 'doanh nghiệp'}.`}
          actions={
            <Button type="primary" size="large" icon={<PlusOutlined />} onClick={openCreateModal}>
              Đăng tin mới
            </Button>
          }
        />

        <div className="stat-grid">
          <StatCard
            label="Tổng tin đã đăng"
            value={stats?.summary?.total_jobs || jobs.length}
            loading={loading && !stats}
          />
          <StatCard
            label="Tin đang tuyển"
            value={stats?.summary?.active_jobs || jobs.filter(j => j.status === 'approved').length}
            loading={loading && !stats}
          />
          <StatCard
            label="Hồ sơ ứng viên nộp"
            value={stats?.summary?.total_applications || 0}
            loading={loading && !stats}
          />
          <StatCard
            label="Lịch phỏng vấn đã xếp"
            value={stats?.summary?.total_interviews || 0}
            loading={loading && !stats}
          />
        </div>

        <section className="panel cdash__panel">
          <h2 className="panel__title">Danh sách tin ({jobs.length})</h2>
          <Table
            columns={columns}
            dataSource={jobs}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={{ pageSize: 8 }}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: (
                <EmptyState
                  title="Chưa có tin tuyển dụng nào"
                  description="Đăng tin đầu tiên để sinh viên UTEHY tìm thấy vị trí thực tập của bạn."
                  action={
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
                      Đăng tin mới
                    </Button>
                  }
                />
              )
            }}
          />
        </section>

        <CompanyTrends />
      </div>

      {/* Modal Create / Edit Job */}
      <Modal
        open={jobModalOpen}
        title={editingJob ? 'Chỉnh sửa tin tuyển dụng' : 'Đăng tin tuyển dụng thực tập mới'}
        onCancel={() => setJobModalOpen(false)}
        footer={null}
        width={780}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmitJob}
          className="cdash__form"
        >
          <Form.Item
            name="title"
            label="Tiêu đề công việc"
            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề' }]}
          >
            <Input placeholder="VD: Thực tập sinh Node.js / ReactJS Developer" />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="category_id"
                label={
                  <Space>
                    <span>Ngành nghề</span>
                    <Text type="secondary" className="cdash__hint">(Có thể chọn hoặc tự thêm mới)</Text>
                  </Space>
                }
                rules={[{ required: true, message: 'Chọn ngành nghề' }]}
              >
                <Select
                  placeholder="Chọn ngành nghề có sẵn hoặc thêm mới..."
                  showSearch
                  optionFilterProp="children"
                  dropdownRender={(menu) => (
                    <>
                      {menu}
                      <Divider style={{ margin: '8px 0' }} />
                      <Space className="cdash__cat-add">
                        <Input
                          placeholder="Nhập tên ngành nghề mới..."
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddNewCategory(e);
                            }
                          }}
                          style={{ flex: 1 }}
                        />
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          loading={addingCategory}
                          onClick={handleAddNewCategory}
                        >
                          Thêm
                        </Button>
                      </Space>
                    </>
                  )}
                >
                  {categories.map((c) => (
                    <Option key={c.id} value={c.id}>{c.name}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="job_type" label="Hình thức làm việc">
                <Select>
                  <Option value="internship">Thực tập sinh (Internship)</Option>
                  <Option value="full_time">Toàn thời gian (Full-time)</Option>
                  <Option value="part_time">Bán thời gian (Part-time)</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="location"
                label="Địa điểm làm việc"
                rules={[{ required: true, message: 'Nhập địa điểm' }]}
              >
                <Input placeholder="Hà Nội / Hưng Yên / TP.HCM" />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="quantity" label="Số lượng tuyển">
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item
                name="deadline"
                label="Hạn nộp hồ sơ"
                rules={[{ required: true, message: 'Vui lòng chọn hạn nộp hồ sơ' }]}
              >
                <DatePicker
                  style={{ width: '100%' }}
                  format="DD/MM/YYYY"
                  placeholder="Chọn ngày hết hạn"
                  disabledDate={(current) => current && current < dayjs().startOf('day')}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="salary_min" label="Mức lương / Trợ cấp tối thiểu (VNĐ)">
                <InputNumber
                  style={{ width: '100%' }}
                  formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(val) => val.replace(/\$\s?|(,*)/g, '')}
                  step={500000}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="salary_max" label="Mức lương / Trợ cấp tối đa (VNĐ)">
                <InputNumber
                  style={{ width: '100%' }}
                  formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(val) => val.replace(/\$\s?|(,*)/g, '')}
                  step={500000}
                />
              </Form.Item>
            </Col>
          </Row>

          {isInternship && (
            <fieldset className="cdash__internship">
              <legend>Thông tin thực tập</legend>
              <Row gutter={16}>
                <Col xs={12} md={8}>
                  <Form.Item
                    name="duration_months"
                    label="Thời lượng (tháng)"
                    rules={[{ required: true, message: 'Nhập số tháng, từ 1 đến 12' }]}
                  >
                    <InputNumber min={1} max={12} precision={0} placeholder="VD: 3" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={12} md={8}>
                  <Form.Item
                    name="sessions_per_week"
                    label="Số buổi mỗi tuần"
                    rules={[{ required: true, message: 'Nhập số buổi, từ 1 đến 12' }]}
                  >
                    <InputNumber min={1} max={12} precision={0} placeholder="VD: 6" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="start_date" label="Ngày bắt đầu">
                    <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Để trống nếu linh hoạt" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="supports_report" valuePropName="checked" className="cdash__report">
                <Checkbox>Hỗ trợ đóng dấu và số liệu để sinh viên làm báo cáo thực tập</Checkbox>
              </Form.Item>
            </fieldset>
          )}

          <Form.Item
            name="skills"
            label="Kỹ năng cần có"
            extra="Chọn hoặc gõ rồi nhấn Enter, tối đa 8 kỹ năng. Sinh viên thấy các nhãn này ngay trên thẻ tin."
            rules={[{
              validator: (_, value) => ((value || []).some((s) => s.trim().length > 40)
                ? Promise.reject(new Error('Mỗi kỹ năng tối đa 40 ký tự'))
                : Promise.resolve())
            }]}
          >
            <Select
              mode="tags"
              maxCount={MAX_SKILLS}
              tokenSeparators={[',', ';']}
              placeholder="VD: React, Node.js"
              options={SKILL_SUGGESTIONS.map((value) => ({ value, label: value }))}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="Mô tả công việc"
            rules={[{ required: true, message: 'Vui lòng nhập mô tả công việc' }]}
          >
            <TextArea rows={4} placeholder="Chi tiết các đầu việc, dự án tham gia..." />
          </Form.Item>

          <Form.Item name="requirements" label="Yêu cầu ứng viên">
            <TextArea rows={4} placeholder="Kiến thức nền tảng, kỹ năng công nghệ, tinh thần thái độ..." />
          </Form.Item>

          <Form.Item name="benefits" label="Quyền lợi & Phúc lợi">
            <TextArea rows={3} placeholder="Mức trợ cấp, cơ hội lên chính thức, trang thiết bị, dấu thực tập..." />
          </Form.Item>

          <div className="cdash__form-actions">
            <Button onClick={() => setJobModalOpen(false)}>Huỷ</Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              {editingJob ? 'Lưu thay đổi' : 'Đăng tin tuyển dụng'}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
