import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, Button, message } from 'antd';
import {
  EnvironmentOutlined,
  WalletOutlined,
  GlobalOutlined,
  PhoneOutlined,
  SendOutlined,
  HeartOutlined,
  HeartFilled,
  CheckCircleFilled,
  ExportOutlined
} from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ApplyModal from './ApplyModal';
import { isDeadlinePassed } from '../utils/jobDeadline';
import { formatSalary, JOB_TYPE_LABELS } from '../utils/jobFormat';
import DeadlineStamp from './ui/DeadlineStamp';
import InternshipFacts from './ui/InternshipFacts';
import SkillTags from './ui/SkillTags';
import CompanyMark from './ui/CompanyMark';
import StatusTag from './ui/StatusTag';
import './JobDetailModal.css';
export default function JobDetailModal({ visible, job: initialJob, onClose, onRefresh }) {
  const navigate = useNavigate();
  const { isCandidate } = useAuth();
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [job, setJob] = useState(initialJob);
  const [saved, setSaved] = useState(Boolean(initialJob?.is_saved));
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0); // tăng khi bấm Thử lại

  useEffect(() => {
    if (!visible || !initialJob?.id) return undefined;
    let alive = true; // đóng hộp hoặc mở tin khác thì bỏ kết quả về muộn
    setJob(initialJob);
    setSaved(Boolean(initialJob.is_saved));
    setLoadError('');

    // Gọi API GET /api/jobs/:id để tự động tăng lượt xem (view_count + 1) và lấy thông tin mới nhất
    api.get(`/jobs/${initialJob.id}`)
      .then((res) => {
        if (alive && res?.data) {
          setJob(res.data);
          setSaved(Boolean(res.data.is_saved));
        }
      })
      .catch((err) => { if (alive) setLoadError(err.message || 'Không tải được nội dung tin'); });
    return () => { alive = false; };
  }, [visible, initialJob?.id, attempt]);

  const handleClose = () => {
    if (onClose) onClose();
    if (onRefresh) onRefresh();
  };

  if (!job) return null;

  const handleToggleSave = async () => {
    if (!isCandidate) {
      message.warning('Vui lòng chọn vai trò Sinh viên để lưu việc làm');
      return;
    }
    try {
      const res = await api.post('/saved-jobs/toggle', { job_id: job.id });
      if (res?.data) {
        setSaved(res.data.is_saved);
        message.success(res.message);
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      message.error(err.message);
    }
  };

  const closed = job.status === 'closed' || isDeadlinePassed(job.deadline);

  return (
    <>
      <Modal
        open={visible}
        onCancel={handleClose}
        footer={null}
        width={820}
        style={{ top: 24 }}
        className="job-modal"
        styles={{ body: { maxHeight: '82vh', overflowY: 'auto' } }}
      >
        {/* Đầu tin */}
        <div className="job-modal__head">
          <CompanyMark name={job.company_name} logoUrl={job.company_logo} size={56} />
          <div className="job-modal__titles">
            <h2 className="job-modal__title display">{job.title}</h2>
            {job.company_id ? (
              <button
                type="button"
                className="job-modal__company"
                onClick={() => {
                  handleClose();
                  navigate(`/companies/${job.company_id}`);
                }}
              >
                {job.company_name}
              </button>
            ) : (
              <span className="job-modal__company is-static">{job.company_name}</span>
            )}
          </div>
        </div>

        {/* Hạn nộp và thông tin chính */}
        <div className="job-modal__key">
          <DeadlineStamp deadline={job.deadline} />
          <dl className="job-modal__facts">
            <div><dt>Lương</dt><dd><WalletOutlined /> {formatSalary(job)}</dd></div>
            <div><dt>Địa điểm</dt><dd><EnvironmentOutlined /> {job.location}</dd></div>
            <div><dt>Hình thức</dt><dd>{JOB_TYPE_LABELS[job.job_type] || job.job_type}</dd></div>
            {job.category_name && <div><dt>Ngành</dt><dd>{job.category_name}</dd></div>}
            <div>
              <dt>Hạn nộp</dt>
              <dd className={closed ? 'is-expired' : ''}>
                {job.deadline
                  ? `${closed ? 'Đã hết hạn, ' : ''}${new Date(job.deadline).toLocaleDateString('vi-VN')}`
                  : 'Tuyển liên tục'}
              </dd>
            </div>
            <div><dt>Số lượng tuyển</dt><dd>{job.quantity || 1} người</dd></div>
            <div><dt>Lượt xem</dt><dd>{job.view_count || 1} lượt</dd></div>
            <InternshipFacts job={job} />
          </dl>
        </div>

        {/* Action buttons */}
        <div className="job-modal__actions">
          {job.application_status ? (
            <span className="job-modal__applied">
              <CheckCircleFilled /> Bạn đã ứng tuyển
              <StatusTag kind="application" status={job.application_status} />
            </span>
          ) : closed ? (
            <Button disabled>Đã hết hạn nộp hồ sơ</Button>
          ) : (
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => setApplyModalOpen(true)}
            >
              Ứng tuyển ngay
            </Button>
          )}

          <Button
            icon={saved ? <HeartFilled className="job-modal__heart" /> : <HeartOutlined />}
            onClick={handleToggleSave}
          >
            {saved ? 'Đã lưu' : 'Lưu tin'}
          </Button>

          <Button
            icon={<ExportOutlined />}
            onClick={() => {
              handleClose();
              navigate(`/jobs/${job.id}`);
            }}
          >
            Xem trang riêng
          </Button>
        </div>

        {/* Nội dung tin */}
        <section className="job-modal__section">
          <h3 className="display">Mô tả công việc</h3>
          {loadError ? (
            <div className="job-modal__failed" role="alert">
              <span>Không tải được nội dung tin: {loadError}</span>
              <Button onClick={() => setAttempt((n) => n + 1)}>Thử lại</Button>
            </div>
          ) : (
            <div className="job-modal__text">{job.description ?? 'Đang tải nội dung...'}</div>
          )}
        </section>

        {job.skills?.length > 0 && (
          <section className="job-modal__section">
            <h3 className="display">Kỹ năng cần có</h3>
            <SkillTags skills={job.skills} />
          </section>
        )}

        {job.requirements && (
          <section className="job-modal__section">
            <h3 className="display">Yêu cầu ứng viên</h3>
            <div className="job-modal__text">{job.requirements}</div>
          </section>
        )}

        {job.benefits && (
          <section className="job-modal__section">
            <h3 className="display">Quyền lợi được hưởng</h3>
            <div className="job-modal__text">{job.benefits}</div>
          </section>
        )}

        {/* Company Info */}
        <section className="job-modal__section job-modal__company-info">
          <h3 className="display">Về {job.company_name}</h3>
          <ul className="job-modal__contact">
            {job.company_address && (
              <li><EnvironmentOutlined /> <span>{job.company_address}</span></li>
            )}
            {job.company_website && (
              <li>
                <GlobalOutlined />{' '}
                <a href={job.company_website} target="_blank" rel="noreferrer">
                  {job.company_website}
                </a>
              </li>
            )}
            {job.company_phone && (
              <li><PhoneOutlined /> <span>{job.company_phone}</span></li>
            )}
          </ul>
          {job.company_description && (
            <p className="job-modal__company-desc">{job.company_description}</p>
          )}
        </section>
      </Modal>

      {/* Apply Modal */}
      <ApplyModal
        visible={applyModalOpen}
        job={job}
        onClose={() => setApplyModalOpen(false)}
        onSuccess={() => {
          if (onRefresh) onRefresh();
          onClose();
        }}
      />
    </>
  );
}
