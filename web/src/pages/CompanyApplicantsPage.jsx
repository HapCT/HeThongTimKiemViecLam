import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Table,
  Button,
  Select,
  Typography,
  Modal,
  Form,
  Input,
  DatePicker,
  Radio,
  message,
  Space,
  Avatar
} from 'antd';
import {
  UserOutlined,
  CalendarOutlined,
  FileTextOutlined,
  FileExcelOutlined,
  MessageOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../api/client';
import { downloadCVAsPDF, cvShowsPhoto } from '../utils/cvExporter';
import { useAuth } from '../context/AuthContext';
import { fetchProtectedCvBlobUrl, openProtectedCvInNewTab } from '../api/fileHelper';
import { getNextStatuses, canScheduleInterview } from '../utils/applicationStatus';
import { statusText } from '../utils/statusLabels';
import PageHeader from '../components/ui/PageHeader';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import ApplicationMatchModal from '../components/ApplicationMatchModal';
import { matchLevel } from '../utils/matchLevel';
import { openConversation } from '../utils/chat';
import './CompanyApplicantsPage.css';

const { Text } = Typography;
const { TextArea } = Input;
const { Option } = Select;

function parseCvContent(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export default function CompanyApplicantsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [applicants, setApplicants] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(searchParams.get('job_id') || '');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [loading, setLoading] = useState(true);

  // Status update modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [statusForm] = Form.useForm();

  // Interview schedule modal
  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [interviewForm] = Form.useForm();
  const interviewFormat = Form.useWatch('format', interviewForm);
  const [scheduling, setScheduling] = useState(false);

  // CV View modal
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [matchApp, setMatchApp] = useState(null); // hồ sơ đang xem điểm AI
  const [viewingCv, setViewingCv] = useState(null);
  const [cvBlobUrl, setCvBlobUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let blobUrl = null;
    if (viewingCv?.cv_file_url) {
      fetchProtectedCvBlobUrl(viewingCv.cv_file_url)
        .then((url) => {
          if (active) {
            blobUrl = url;
            setCvBlobUrl(url);
          } else {
            URL.revokeObjectURL(url);
          }
        })
        .catch((err) => {
          if (active) {
            setCvBlobUrl(null);
            message.error(err.message);
          }
        });
    } else {
      setCvBlobUrl(null);
    }
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [viewingCv]);

  useEffect(() => {
    fetchJobs();
    fetchApplicants();
  }, [selectedJobId, selectedStatus]);

  async function fetchJobs() {
    try {
      const res = await api.get('/jobs/company/my-jobs');
      if (res?.data) setJobs(res.data);
    } catch {}
  }

  async function fetchApplicants() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedJobId) params.append('job_id', selectedJobId);
      if (selectedStatus && selectedStatus !== 'all') params.append('status', selectedStatus);

      const res = await api.get(`/applications/company/all?${params.toString()}`);
      if (res?.data) {
        setApplicants(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const openStatusModal = (record) => {
    setSelectedApp(record);
    statusForm.setFieldsValue({
      status: undefined,
      note: record.note || ''
    });
    setStatusModalOpen(true);
  };

  const handleUpdateStatus = async (values) => {
    if (!selectedApp) return;
    try {
      await api.patch(`/applications/${selectedApp.id}/status`, values);
      message.success('Đã cập nhật trạng thái hồ sơ');
      setStatusModalOpen(false);
      fetchApplicants();
    } catch (err) {
      message.error(err.message);
    }
  };

  const openInterviewModal = (record) => {
    setSelectedApp(record);
    const companyAddress = user?.company_address || user?.address || 'Tòa nhà FPT Cầu Giấy, Phố Duy Tân, Dịch Vọng Hậu, Cầu Giấy, Hà Nội';
    interviewForm.setFieldsValue({
      scheduled_at: dayjs().add(2, 'day').hour(9).minute(30),
      format: 'offline',
      location: companyAddress,
      note: 'Phỏng vấn chuyên môn và trao đổi kế hoạch thực tập'
    });
    setInterviewModalOpen(true);
  };

  const handleScheduleInterview = async (values) => {
    if (!selectedApp) return;
    setScheduling(true);
    try {
      await api.post('/interviews', {
        application_id: selectedApp.id,
        scheduled_at: values.scheduled_at.format('YYYY-MM-DD HH:mm:ss'),
        format: values.format,
        location: values.location,
        note: values.note
      });
      message.success('Đã xếp lịch phỏng vấn và gửi thông báo tới ứng viên');
      setInterviewModalOpen(false);
      fetchApplicants();
    } catch (err) {
      message.error(err.message);
    } finally {
      setScheduling(false);
    }
  };

  const openCvView = (record) => {
    setViewingCv(record);
    setCvModalOpen(true);
  };

  const statusOptionLabels = {
    viewed: 'Đã xem hồ sơ',
    interview: 'Mời phỏng vấn',
    accepted: 'Tiếp nhận thực tập (Trúng tuyển)',
    rejected: 'Từ chối hồ sơ'
  };

  const columns = [
    {
      title: 'Ứng viên',
      key: 'candidate',
      render: (_, record) => (
        <div className="capp__candidate">
          <Avatar
            size={40}
            src={record.candidate_avatar}
            icon={<UserOutlined />}
            className="capp__avatar"
          />
          <div className="capp__candidate-text">
            <div className="capp__name">{record.candidate_name}</div>
            <div className="capp__meta">
              {record.university} {record.gpa ? `· GPA ${record.gpa}` : ''}
            </div>
            <div className="capp__meta capp__meta--soft">{record.candidate_email}</div>
          </div>
        </div>
      )
    },
    {
      title: 'Vị trí ứng tuyển',
      dataIndex: 'job_title',
      key: 'job_title',
      render: (t) => <span className="capp__job">{t}</span>
    },
    {
      title: 'Hồ sơ CV',
      key: 'cv',
      render: (_, record) => (
        <Button
          type="link"
          icon={<FileTextOutlined />}
          onClick={() => openCvView(record)}
          className="capp__cv-link"
        >
          {record.cv_title}
        </Button>
      )
    },
    {
      title: 'Ngày nộp',
      dataIndex: 'applied_at',
      key: 'applied_at',
      render: (d) => <span className="capp__date">{new Date(d).toLocaleDateString('vi-VN')}</span>
    },
    {
      title: 'Độ phù hợp',
      dataIndex: 'match_score',
      key: 'match_score',
      sorter: (a, b) => (a.match_score ?? -1) - (b.match_score ?? -1),
      render: (score, record) => (
        <button type="button" className="capp__match" onClick={() => setMatchApp(record)}>
          {score === null || score === undefined ? (
            <span className="capp__match-none">Chưa chấm</span>
          ) : (
            <>
              <strong className="display">{score}</strong>
              <span>{matchLevel(score).text}</span>
            </>
          )}
        </button>
      )
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status) => <StatusTag kind="application" status={status} />
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_, record) => (
        <Space size={6}>
          <Button
            size="small"
            disabled={getNextStatuses(record.status).length === 0}
            title={getNextStatuses(record.status).length === 0 ? 'Hồ sơ đã có kết quả cuối cùng' : undefined}
            onClick={() => openStatusModal(record)}
          >
            Cập nhật
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<CalendarOutlined />}
            disabled={!canScheduleInterview(record.status)}
            title={!canScheduleInterview(record.status) ? 'Hồ sơ đã có kết quả cuối cùng' : undefined}
            onClick={() => openInterviewModal(record)}
          >
            Hẹn PV
          </Button>
          <Button
            size="small"
            icon={<MessageOutlined />}
            aria-label={`Nhắn tin với ${record.candidate_name}`}
            onClick={() => openConversation(record.id, 'company', navigate).catch((err) => message.error(err.message))}
          >
            Nhắn tin
          </Button>
        </Space>
      )
    }
  ];

  const handleExportExcel = async () => {
    if (applicants.length === 0) {
      message.warning('Không có dữ liệu ứng viên để xuất');
      return;
    }
    const data = applicants.map((a, idx) => ({
      'STT': idx + 1,
      'Họ và tên': a.candidate_name,
      'Vị trí ứng tuyển': a.job_title,
      'Email': a.candidate_email,
      'Số điện thoại': a.candidate_phone,
      'Trường đào tạo': a.university,
      'Chuyên ngành': a.major,
      'GPA': a.gpa,
      'Trạng thái': a.status === 'accepted' ? 'Trúng tuyển' : a.status === 'interview' ? 'Mời phỏng vấn' : a.status === 'viewed' ? 'Đã xem' : a.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt',
      'Ngày nộp hồ sơ': new Date(a.applied_at).toLocaleDateString('vi-VN'),
      'Ghi chú': a.note || ''
    }));

    const XLSX = await import('xlsx');

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'UngVien');
    XLSX.writeFile(workbook, `Danh_sach_ung_vien_${new Date().toISOString().slice(0, 10)}.xlsx`);
    message.success('Xuất file Excel danh sách ứng viên thành công!');
  };

  return (
    <div className="capp">
      <div className="app-container">
        <PageHeader
          title="Hồ sơ ứng viên"
          description="Xem hồ sơ, cập nhật kết quả và xếp lịch phỏng vấn cho sinh viên đã ứng tuyển."
          actions={
            <Button icon={<FileExcelOutlined />} onClick={handleExportExcel}>
              Xuất Excel danh sách
            </Button>
          }
        />

        <div className="capp__filters">
          <Select
            placeholder="Lọc theo tin tuyển dụng"
            value={selectedJobId || undefined}
            onChange={setSelectedJobId}
            allowClear
            className="capp__filter capp__filter--job"
          >
            {jobs.map((j) => (
              <Option key={j.id} value={j.id}>{j.title}</Option>
            ))}
          </Select>

          <Select
            value={selectedStatus}
            onChange={setSelectedStatus}
            className="capp__filter capp__filter--status"
          >
            <Option value="all">Tất cả trạng thái</Option>
            <Option value="submitted">{statusText('application', 'submitted')}</Option>
            <Option value="viewed">{statusText('application', 'viewed')}</Option>
            <Option value="interview">{statusText('application', 'interview')}</Option>
            <Option value="accepted">{statusText('application', 'accepted')}</Option>
            <Option value="rejected">{statusText('application', 'rejected')}</Option>
          </Select>
        </div>

        <section className="panel capp__panel">
          <Table
            columns={columns}
            dataSource={applicants}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={{ pageSize: 8 }}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: (
                <EmptyState
                  title="Chưa có hồ sơ nào"
                  description={
                    selectedJobId || selectedStatus !== 'all'
                      ? 'Không có hồ sơ khớp bộ lọc. Bỏ bớt bộ lọc để xem tất cả hồ sơ.'
                      : 'Khi sinh viên ứng tuyển vào tin của bạn, hồ sơ sẽ hiện ở đây.'
                  }
                />
              )
            }}
          />
        </section>
      </div>

      {/* Status Update Modal */}
      <Modal
        open={statusModalOpen}
        title="Cập nhật trạng thái hồ sơ"
        onCancel={() => setStatusModalOpen(false)}
        footer={null}
      >
        <Form form={statusForm} layout="vertical" onFinish={handleUpdateStatus} className="capp__form">
          {selectedApp && (
            <div className="capp__current-status">
              <Text type="secondary">Trạng thái hiện tại: </Text>
              <StatusTag kind="application" status={selectedApp.status} />
            </div>
          )}
          <Form.Item
            name="status"
            label="Chuyển sang"
            rules={[{ required: true, message: 'Vui lòng chọn trạng thái mới' }]}
          >
            <Select placeholder="Chọn trạng thái mới">
              {getNextStatuses(selectedApp?.status).map((s) => (
                <Option key={s} value={s}>{statusOptionLabels[s]}</Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="note" label="Ghi chú phản hồi cho sinh viên">
            <TextArea rows={4} placeholder="Nhập nhận xét hoặc thông tin bổ sung cho ứng viên..." />
          </Form.Item>

          <div className="capp__form-actions">
            <Button onClick={() => setStatusModalOpen(false)}>Huỷ</Button>
            <Button type="primary" htmlType="submit">
              Lưu trạng thái
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Schedule Interview Modal */}
      <Modal
        open={interviewModalOpen}
        title="Xếp lịch phỏng vấn"
        onCancel={() => setInterviewModalOpen(false)}
        footer={null}
        width={560}
      >
        <Form form={interviewForm} layout="vertical" onFinish={handleScheduleInterview} className="capp__form">
          <div className="capp__summary">
            <div><span className="capp__summary-label">Ứng viên</span> {selectedApp?.candidate_name}</div>
            <div><span className="capp__summary-label">Vị trí</span> {selectedApp?.job_title}</div>
          </div>

          <Form.Item
            name="scheduled_at"
            label="Thời gian phỏng vấn"
            rules={[{ required: true, message: 'Vui lòng chọn thời gian' }]}
          >
            <DatePicker showTime format="DD/MM/YYYY HH:mm" className="capp__full" size="large" />
          </Form.Item>

          <Form.Item name="format" label="Hình thức phỏng vấn">
            <Radio.Group
              onChange={(e) => {
                const isOff = e.target.value === 'offline';
                if (isOff) {
                  const companyAddress = user?.company_address || user?.address || '';
                  interviewForm.setFieldsValue({ location: companyAddress });
                } else {
                  interviewForm.setFieldsValue({ location: '' });
                }
              }}
            >
              <Radio value="offline">Trực tiếp tại trụ sở</Radio>
              <Radio value="online">Trực tuyến (Google Meet / Zoom)</Radio>
            </Radio.Group>
          </Form.Item>

          {interviewFormat === 'online' ? (
            <Form.Item
              name="location"
              label="Đường dẫn cuộc họp trực tuyến (Google Meet / Zoom)"
              rules={[{ required: true, message: 'Vui lòng cung cấp link họp trực tuyến' }]}
              extra="Link phòng họp online gửi tới sinh viên."
            >
              <Input placeholder="https://meet.google.com/abc-defg-hij" size="large" />
            </Form.Item>
          ) : (
            <Form.Item
              name="location"
              label="Địa chỉ phỏng vấn trực tiếp"
              rules={[{ required: true, message: 'Vui lòng cung cấp địa chỉ trụ sở phỏng vấn' }]}
              extra="Đã tự động điền địa chỉ trụ sở công ty. Bạn có thể bổ sung số phòng họp cụ thể."
            >
              <Input placeholder="Tòa nhà FPT Cầu Giấy, Phố Duy Tân, Cầu Giấy, Hà Nội (Phòng họp 302)" size="large" />
            </Form.Item>
          )}

          <Form.Item name="note" label="Ghi chú chuẩn bị cho ứng viên">
            <TextArea rows={3} placeholder="Mang theo CV in, bản trình bày đồ án, bảng điểm..." />
          </Form.Item>

          <div className="capp__form-actions">
            <Button onClick={() => setInterviewModalOpen(false)}>Huỷ</Button>
            <Button type="primary" htmlType="submit" loading={scheduling}>
              Gửi lịch phỏng vấn
            </Button>
          </div>
        </Form>
      </Modal>

      {/* CV View Modal */}
      <Modal
        open={cvModalOpen}
        title={
          <div className="capp__cv-modal-head">
            <span>Hồ sơ CV của ứng viên</span>
            {viewingCv && (
              <Button
                onClick={() =>
                  downloadCVAsPDF(viewingCv, {
                    fullName: viewingCv.candidate_name,
                    title: viewingCv.cv_title,
                    email: viewingCv.candidate_email,
                    phone: viewingCv.candidate_phone,
                    university: viewingCv.university,
                    gpa: viewingCv.gpa,
                    cover_letter: viewingCv.cover_letter,
                    avatarUrl: viewingCv.candidate_avatar
                  })
                }
              >
                Tải CV (PDF)
              </Button>
            )}
          </div>
        }
        onCancel={() => setCvModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setCvModalOpen(false)}>
            Đóng
          </Button>,
          viewingCv?.cv_file_url ? (
            <Button
              key="open-pdf"
              type="primary"
              onClick={() => openProtectedCvInNewTab(viewingCv.cv_file_url).catch((err) => message.error(err.message))}
            >
              Mở tệp PDF gốc của ứng viên
            </Button>
          ) : (
            <Button
              key="download"
              type="primary"
              onClick={() =>
                downloadCVAsPDF(viewingCv, {
                  fullName: viewingCv.candidate_name,
                  title: viewingCv.cv_title,
                  email: viewingCv.candidate_email,
                  phone: viewingCv.candidate_phone,
                  university: viewingCv.university,
                  gpa: viewingCv.gpa,
                  cover_letter: viewingCv.cover_letter,
                  avatarUrl: viewingCv.candidate_avatar
                })
              }
            >
              Tải CV về máy (PDF)
            </Button>
          )
        ]}
        width={750}
      >
        {viewingCv && (
          <div className="capp__cv">
            <div className="capp__cv-head">
              {/* CV tạo trực tuyến hiện ảnh hồ sơ (trừ khi sinh viên tắt); CV tệp đã có ảnh trong tệp */}
              {!viewingCv.cv_file_url && viewingCv.candidate_avatar && cvShowsPhoto(parseCvContent(viewingCv.cv_content)) && (
                <img className="capp__cv-photo" src={viewingCv.candidate_avatar} alt="" />
              )}
              <h3 className="capp__cv-name display">{viewingCv.candidate_name}</h3>
              <div className="capp__cv-title">{viewingCv.cv_title}</div>
              <div className="capp__cv-contact">
                <span>Email: <b>{viewingCv.candidate_email}</b></span>
                <span>SĐT: <b>{viewingCv.candidate_phone}</b></span>
                <span>Trường: <b>{viewingCv.university}</b> (GPA: {viewingCv.gpa})</span>
              </div>
            </div>

            {viewingCv.cover_letter && (
              <div className="capp__cv-letter">
                <strong>Thư giới thiệu / Lời nhắn</strong>
                <p>{viewingCv.cover_letter}</p>
              </div>
            )}

            {viewingCv.cv_file_url ? (
              <div className="capp__cv-file">
                <iframe
                  src={cvBlobUrl || ''}
                  title="PDF Preview"
                  width="100%"
                  height="500px"
                />
              </div>
            ) : (
              viewingCv.cv_content && (() => {
                let parsed = {};
                try {
                  parsed = typeof viewingCv.cv_content === 'object' ? viewingCv.cv_content : JSON.parse(viewingCv.cv_content);
                } catch {}

                return (
                  <div>
                    {parsed.objective && (
                      <div className="capp__cv-section">
                        <h4 className="capp__cv-section-title">Mục tiêu nghề nghiệp</h4>
                        <p>{parsed.objective}</p>
                      </div>
                    )}

                    {parsed.skills && (
                      <div className="capp__cv-section">
                        <h4 className="capp__cv-section-title">Kỹ năng</h4>
                        <div className="capp__skills">
                          {parsed.skills.map((s, i) => (
                            <span key={i} className="capp__skill">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        )}
      </Modal>
      <ApplicationMatchModal
        application={matchApp}
        onClose={() => setMatchApp(null)}
        onScored={(appId, score) => setApplicants((list) => list.map((a) => (a.id === appId ? { ...a, match_score: score } : a)))}
      />
    </div>
  );
}
