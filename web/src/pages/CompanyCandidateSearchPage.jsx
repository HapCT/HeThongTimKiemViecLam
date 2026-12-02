import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Avatar,
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Row,
  Col,
  Select,
  Spin,
  Tabs,
  Typography,
  message
} from 'antd';
import { CheckOutlined, ReloadOutlined, SearchOutlined, SendOutlined, UserOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import StatusTag from '../components/ui/StatusTag';
import { isDeadlinePassed } from '../utils/jobDeadline';
import './CompanyCandidateSearchPage.css';

const { Paragraph } = Typography;
const { TextArea } = Input;

const formatDate = (value) => new Date(value).toLocaleDateString('vi-VN');

export default function CompanyCandidateSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'sent' ? 'sent' : 'search';
  const [form] = Form.useForm();
  const [inviteForm] = Form.useForm();
  const [candidates, setCandidates] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, total_pages: 0 });
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inviting, setInviting] = useState(null); // sinh viên đang mở hộp mời
  const [presetJobId, setPresetJobId] = useState(undefined);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState([]);
  const [sentLoading, setSentLoading] = useState(false);

  // Chỉ mời được vào tin đã duyệt và còn hạn
  const openJobs = useMemo(
    () => jobs.filter((job) => job.status === 'approved' && !isDeadlinePassed(job.deadline)),
    [jobs]
  );

  const searchCandidates = useCallback(async (values = {}, page = 1) => {
    setLoading(true);
    try {
      const params = { ...values, followers: values.followers ? 1 : undefined, page, limit: 12 };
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

  const loadSent = useCallback(async () => {
    setSentLoading(true);
    try {
      const response = await api.get('/invitations');
      setSent(response.data || []);
    } catch (error) {
      message.error(error.message || 'Không tải được lời mời đã gửi');
    } finally {
      setSentLoading(false);
    }
  }, []);

  useEffect(() => {
    api.get('/jobs/company/my-jobs')
      .then((response) => setJobs(response.data || []))
      .catch(() => message.warning('Không thể tải danh sách tin tuyển dụng'));
    searchCandidates();
  }, [searchCandidates]);

  useEffect(() => {
    if (tab === 'sent') loadSent();
  }, [tab, loadSent]);

  const handleReset = () => {
    form.resetFields();
    searchCandidates({}, 1);
  };

  const openInvite = (candidate) => {
    // Chọn sẵn tin đang xếp hạng (nếu còn mời được). Hộp mời huỷ form khi đóng nên mỗi lần mở là form mới.
    const ranked = form.getFieldValue('job_id');
    const blocked = [...candidate.invited_job_ids, ...candidate.applied_job_ids];
    const canPreset = ranked && openJobs.some((j) => j.id === ranked) && !blocked.includes(ranked);
    setPresetJobId(canPreset ? ranked : undefined);
    setInviting(candidate);
  };

  const sendInvite = async (values) => {
    setSending(true);
    try {
      const res = await api.post('/invitations', { candidate_id: inviting.id, ...values });
      message.success(res.message || 'Đã gửi lời mời');
      setCandidates((list) => list.map((c) => (
        c.id === inviting.id ? { ...c, invited_job_ids: [...c.invited_job_ids, values.job_id] } : c
      )));
      setInviting(null);
    } catch (error) {
      message.error(error.message || 'Không gửi được lời mời');
    } finally {
      setSending(false);
    }
  };

  // Sinh viên đã được mời / đã nộp mọi tin đang mở thì không mời thêm được
  const canInviteMore = (candidate) => openJobs.some(
    (job) => !candidate.invited_job_ids.includes(job.id) && !candidate.applied_job_ids.includes(job.id)
  );

  const searchPanel = (
    <>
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
              <Form.Item name="followers" valuePropName="checked" noStyle>
                <Checkbox className="csearch__followers">Chỉ sinh viên quan tâm công ty</Checkbox>
              </Form.Item>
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
          description="Thử bỏ bớt điều kiện, hạ GPA tối thiểu hoặc dùng từ khoá ngắn hơn. Sinh viên tắt chế độ cho doanh nghiệp tìm thấy sẽ không hiện ở đây."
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
                  {candidate.is_follower && <span className="csearch__follower">Quan tâm công ty bạn</span>}
                  <span className="csearch__score">Phù hợp {Number(candidate.match_score || 0).toFixed(1)} điểm</span>
                  {candidate.cv_id && <span className="csearch__badge">Đã có CV mặc định</span>}
                </div>
                <Paragraph ellipsis={{ rows: 3 }} className="csearch__bio">
                  {candidate.bio || 'Ứng viên chưa thêm phần giới thiệu.'}
                </Paragraph>
                <div className="csearch__card-foot">
                  {candidate.invited_job_ids.length > 0 && (
                    <span className="csearch__invited"><CheckOutlined /> Đã mời {candidate.invited_job_ids.length} tin</span>
                  )}
                  <Button
                    icon={<SendOutlined />}
                    disabled={!canInviteMore(candidate)}
                    title={!canInviteMore(candidate) ? 'Đã mời hoặc sinh viên đã nộp mọi tin đang mở của bạn' : undefined}
                    onClick={() => openInvite(candidate)}
                  >
                    Mời ứng tuyển
                  </Button>
                </div>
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
    </>
  );

  const sentPanel = sentLoading ? (
    <div className="csearch__loading"><Spin size="large" /></div>
  ) : sent.length === 0 ? (
    <EmptyState
      title="Bạn chưa gửi lời mời nào"
      description='Mở tab "Tìm ứng viên", lọc sinh viên phù hợp rồi bấm "Mời ứng tuyển".'
      action={<Button onClick={() => setSearchParams({})}>Tìm ứng viên</Button>}
    />
  ) : (
    <ul className="csearch__sent">
      {sent.map((item) => (
        <li key={item.id} className="csearch__sent-item">
          <Avatar size={40} src={item.candidate_avatar} icon={<UserOutlined />} className="csearch__avatar" />
          <div className="csearch__sent-text">
            <strong>{item.candidate_name}</strong>
            <span>{item.job_title}</span>
            <span className="csearch__sent-date">
              Mời ngày {formatDate(item.created_at)}
              {item.responded_at && ` · trả lời ngày ${formatDate(item.responded_at)}`}
            </span>
          </div>
          <StatusTag kind="invitation" status={item.status} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="csearch">
      <div className="app-container">
        <PageHeader
          title="Tìm ứng viên"
          description="Xem hồ sơ công khai của sinh viên, xếp hạng theo tin tuyển dụng và mời người phù hợp ứng tuyển. Email, SĐT và CV chỉ hiện khi sinh viên nộp đơn."
        />

        <Tabs
          activeKey={tab}
          onChange={(key) => setSearchParams(key === 'sent' ? { tab: 'sent' } : {})}
          items={[
            { key: 'search', label: 'Tìm ứng viên', children: searchPanel },
            { key: 'sent', label: 'Lời mời đã gửi', children: sentPanel }
          ]}
        />
      </div>

      <Modal
        open={Boolean(inviting)}
        title={<span className="display">Mời {inviting?.full_name} ứng tuyển</span>}
        onCancel={() => setInviting(null)}
        footer={null}
        destroyOnHidden
      >
        {openJobs.length === 0 ? (
          <EmptyState
            title="Bạn chưa có tin nào đang mở"
            description="Chỉ mời được vào tin đã duyệt và còn hạn nộp. Đăng tin mới rồi quay lại."
          />
        ) : (
          <Form form={inviteForm} layout="vertical" onFinish={sendInvite} initialValues={{ job_id: presetJobId }}>
            <Form.Item name="job_id" label="Tin tuyển dụng" rules={[{ required: true, message: 'Chọn tin để mời' }]}>
              <Select
                placeholder="Chọn tin đang mở"
                options={openJobs.map((job) => {
                  const invited = inviting?.invited_job_ids.includes(job.id);
                  const applied = inviting?.applied_job_ids.includes(job.id);
                  return {
                    value: job.id,
                    disabled: invited || applied,
                    label: `${job.title}${invited ? ' (đã mời)' : applied ? ' (đã nộp đơn)' : ''}`
                  };
                })}
              />
            </Form.Item>
            <Form.Item name="message" label="Lời nhắn (không bắt buộc)">
              <TextArea rows={3} maxLength={500} showCount placeholder="Vì sao bạn thấy sinh viên này hợp với vị trí, khi nào có thể bắt đầu..." />
            </Form.Item>
            <p className="csearch__invite-note">
              Sinh viên nhận thông báo ngay. Mỗi công ty gửi tối đa 30 lời mời mỗi ngày.
            </p>
            <div className="csearch__invite-foot">
              <Button onClick={() => setInviting(null)}>Huỷ</Button>
              <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={sending}>Gửi lời mời</Button>
            </div>
          </Form>
        )}
      </Modal>
    </div>
  );
}
