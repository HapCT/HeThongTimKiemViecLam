import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Typography,
  Button,
  Breadcrumb,
  Skeleton,
  message,
  Tooltip
} from 'antd';
import {
  EnvironmentOutlined,
  WalletOutlined,
  GlobalOutlined,
  PhoneOutlined,
  SendOutlined,
  HeartOutlined,
  HeartFilled,
  ShareAltOutlined,
  ArrowLeftOutlined,
  CheckCircleFilled,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ApplyModal from '../components/ApplyModal';
import JobCard from '../components/JobCard';
import DeadlineStamp from '../components/ui/DeadlineStamp';
import InternshipFacts from '../components/ui/InternshipFacts';
import SkillTags from '../components/ui/SkillTags';
import CompanyMark from '../components/ui/CompanyMark';
import StatusTag from '../components/ui/StatusTag';
import EmptyState from '../components/ui/EmptyState';
import { isDeadlinePassed, daysUntilDeadline } from '../utils/jobDeadline';
import { mascotSay } from '../utils/mascot';
import { formatSalary, JOB_TYPE_LABELS } from '../utils/jobFormat';
import CvMatchPanel from '../components/CvMatchPanel';
import './JobDetailPage.css';

const { Paragraph } = Typography;

const formatDate = (value) => new Date(value).toLocaleDateString('vi-VN');

// Tin còn ≤ 3 ngày thì nhờ cú linh vật nhắc nộp sớm (mỗi tin một lần mỗi phiên)
function remindDeadline(job) {
  const days = daysUntilDeadline(job.deadline);
  if (days === null || days < 0 || days > 3) return;
  const text = days === 0
    ? 'Tin này hết hạn nộp hôm nay, nộp ngay kẻo lỡ nhé!'
    : `Tin này còn ${days} ngày là hết hạn, nộp sớm nhé!`;
  mascotSay({ key: `job-${job.id}`, text });
}

export default function JobDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isCandidate } = useAuth();

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [relatedJobs, setRelatedJobs] = useState([]);

  useEffect(() => {
    if (id) {
      window.scrollTo(0, 0);
      fetchJobDetail();
    }
  }, [id]);

  async function fetchJobDetail() {
    setLoading(true);
    try {
      const res = await api.get(`/jobs/${id}`);
      if (res?.data) {
        setJob(res.data);
        setSaved(Boolean(res.data.is_saved));
        remindDeadline(res.data);
        // Đến từ lời mời hoặc nút "Ứng tuyển" trên thẻ tin: mở sẵn hộp nộp đơn nếu còn nộp được
        // (chưa đăng nhập thì hộp này hướng dẫn đăng nhập)
        if (searchParams.get('apply') === '1') {
          if (!res.data.application_status && !isDeadlinePassed(res.data.deadline)) {
            setApplyModalOpen(true);
          }
          setSearchParams({}, { replace: true });
        }

        // Fetch related jobs in same category
        if (res.data.category_id) {
          fetchRelatedJobs(res.data.category_id, res.data.id);
        }
      }
    } catch (err) {
      console.error('Fetch job error:', err);
      message.error('Không thể tải thông tin tin tuyển dụng');
    } finally {
      setLoading(false);
    }
  }

  const fetchRelatedJobs = async (categoryId, currentJobId) => {
    try {
      const res = await api.get(`/jobs?category_id=${categoryId}&limit=4`);
      if (res?.data?.jobs) {
        // filter out current job
        const filtered = res.data.jobs.filter((j) => String(j.id) !== String(currentJobId));
        setRelatedJobs(filtered.slice(0, 3));
      }
    } catch (err) {
      console.error('Fetch related jobs error:', err);
    }
  };

  const handleToggleSave = async () => {
    if (!isCandidate) {
      message.warning('Vui lòng chọn vai trò Sinh viên để lưu việc làm');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/saved-jobs/toggle', { job_id: job.id });
      if (res?.data) {
        setSaved(res.data.is_saved);
        message.success(res.message);
      }
    } catch (err) {
      message.error(err.message || 'Lỗi khi cập nhật trạng thái lưu');
    } finally {
      setSaving(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    message.success('Đã sao chép liên kết tin tuyển dụng vào bộ nhớ tạm!');
  };

  const isExpired = job && (
    job.status === 'closed' ||
    isDeadlinePassed(job.deadline)
  );

  if (loading) {
    return (
      <div className="page job-detail">
        <div className="app-container">
          <Skeleton active paragraph={{ rows: 12 }} />
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="page job-detail">
        <div className="app-container">
          <EmptyState
            title="Không tìm thấy tin tuyển dụng này"
            description="Tin có thể đã bị gỡ hoặc đường dẫn không đúng. Quay lại danh sách để xem các tin đang mở."
            action={
              <Button type="primary" onClick={() => navigate('/jobs')}>
                Quay lại danh sách việc làm
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const goCompany = () => job.company_id && navigate(`/companies/${job.company_id}`);
  const jobTypeText = JOB_TYPE_LABELS[job.job_type] || job.job_type;

  return (
    <div className="page job-detail">
      <div className="app-container">
        {/* Breadcrumb & Navigation */}
        <div className="job-detail__nav">
          <Breadcrumb
            className="job-detail__crumbs"
            items={[
              { title: <Link to="/">Trang chủ</Link> },
              { title: <Link to="/jobs">Tìm việc làm</Link> },
              { title: job.category_name ? <Link to={`/jobs?category_id=${job.category_id}`}>{job.category_name}</Link> : 'Chi tiết' },
              { title: <span className="job-detail__crumb-current">{job.title}</span> }
            ]}
          />
          <Button
            type="link"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/jobs')}
            className="job-detail__back"
          >
            Quay lại danh sách
          </Button>
        </div>

        <div className="job-detail__layout">
          {/* Đầu tin: tiêu đề, công ty, hạn nộp và các thông tin chính */}
          <header className="panel job-detail__head">
            <div className="job-detail__title-row">
              <button
                type="button"
                className="job-detail__logo"
                onClick={goCompany}
                disabled={!job.company_id}
                aria-label={`Trang công ty ${job.company_name}`}
              >
                <CompanyMark name={job.company_name} logoUrl={job.company_logo} size={56} />
              </button>
              <div className="job-detail__titles">
                <h1 className="job-detail__title display">{job.title}</h1>
                <p className="job-detail__company">
                  {job.company_id ? (
                    <Link to={`/companies/${job.company_id}`}>{job.company_name}</Link>
                  ) : (
                    <span>{job.company_name}</span>
                  )}
                  {job.company_industry && <span className="job-detail__industry"> · {job.company_industry}</span>}
                </p>
              </div>
            </div>

            <div className="job-detail__key">
              <DeadlineStamp deadline={job.deadline} />
              <dl className="job-detail__facts">
                <div>
                  <dt>Lương</dt>
                  <dd className="job-detail__salary"><WalletOutlined /> {formatSalary(job)}{!job.salary_negotiable && (job.salary_min || job.salary_max) ? ' / tháng' : ''}</dd>
                </div>
                <div>
                  <dt>Địa điểm</dt>
                  <dd><EnvironmentOutlined /> {job.location}</dd>
                </div>
                <div>
                  <dt>Hình thức</dt>
                  <dd>{jobTypeText}</dd>
                </div>
                {job.category_name && (
                  <div>
                    <dt>Ngành</dt>
                    <dd>{job.category_name}</dd>
                  </div>
                )}
                <InternshipFacts job={job} />
              </dl>
            </div>

            <ul className="job-detail__stats">
              <li>Cần tuyển {job.quantity || 1} người</li>
              <li>{job.applicant_count || 0} hồ sơ đã nộp</li>
              <li>{job.view_count || 1} lượt xem</li>
              <li>Đăng ngày {job.created_at ? formatDate(job.created_at) : 'mới cập nhật'}</li>
            </ul>
          </header>

          <aside className="job-detail__aside">
            {/* Ứng tuyển */}
            <div className="panel job-detail__apply">
              <p className="job-detail__deadline-line">
                {job.deadline ? (
                  isExpired ? (
                    <span className="job-detail__expired">Đã hết hạn nộp ({formatDate(job.deadline)})</span>
                  ) : (
                    <>Hạn nộp hồ sơ: <strong>{formatDate(job.deadline)}</strong></>
                  )
                ) : (
                  <>Tuyển liên tục, không giới hạn hạn nộp</>
                )}
              </p>

              {job.application_status ? (
                <div className="job-detail__applied">
                  <span><CheckCircleFilled /> Bạn đã ứng tuyển</span>
                  <StatusTag kind="application" status={job.application_status} />
                </div>
              ) : isExpired ? (
                <Button disabled size="large" block className="job-detail__cta">
                  Đã hết hạn nộp đơn
                </Button>
              ) : (
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<SendOutlined />}
                  className="job-detail__cta"
                  onClick={() => setApplyModalOpen(true)}
                >
                  Ứng tuyển ngay
                </Button>
              )}

              {job.source_url && (
                <p className="job-detail__source">
                  Tin mô phỏng, <a href={job.source_url} target="_blank" rel="noopener noreferrer">xem tin gốc</a>
                </p>
              )}

              <div className="job-detail__secondary">
                <Button
                  className="job-detail__save"
                  icon={saved ? <HeartFilled className="job-detail__heart" /> : <HeartOutlined />}
                  loading={saving}
                  onClick={handleToggleSave}
                >
                  {saved ? 'Đã lưu' : 'Lưu tin'}
                </Button>
                <Tooltip title="Chia sẻ liên kết">
                  <Button icon={<ShareAltOutlined />} onClick={handleShare} aria-label="Sao chép liên kết" />
                </Tooltip>
              </div>

              <dl className="job-detail__summary">
                <div><dt>Hình thức</dt><dd>{jobTypeText}</dd></div>
                <div><dt>Ngành nghề</dt><dd>{job.category_name || 'Khác'}</dd></div>
                <div><dt>Số lượng tuyển</dt><dd>{job.quantity || 1} người</dd></div>
                <div>
                  <dt>Ngày đăng tin</dt>
                  <dd>{job.created_at ? formatDate(job.created_at) : 'Mới cập nhật'}</dd>
                </div>
                <div>
                  <dt>Hạn nộp hồ sơ</dt>
                  <dd className={isExpired ? 'is-expired' : ''}>
                    {job.deadline ? formatDate(job.deadline) : 'Tuyển liên tục'}
                  </dd>
                </div>
              </dl>
            </div>

            {isCandidate && job.status === 'approved' && <CvMatchPanel jobId={job.id} />}

            {/* Công ty */}
            <div className="panel job-detail__company-panel">
              <div className="job-detail__company-head">
                <CompanyMark name={job.company_name} logoUrl={job.company_logo} size={48} />
                <div className="job-detail__company-text">
                  <strong>{job.company_name}</strong>
                  <span>{job.company_industry || 'Công nghệ'}</span>
                </div>
              </div>

              {job.company_description && (
                <Paragraph ellipsis={{ rows: 3 }} className="job-detail__company-desc">
                  {job.company_description}
                </Paragraph>
              )}

              <ul className="job-detail__contact">
                {job.company_size && (
                  <li><span className="job-detail__contact-label">Quy mô</span> {job.company_size}</li>
                )}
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

              {job.company_id && (
                <Button block onClick={() => navigate(`/companies/${job.company_id}`)}>
                  Xem trang công ty
                </Button>
              )}

              {Boolean(job.is_partner) && (
                <p className="job-detail__trust">
                  <SafetyCertificateOutlined />
                  <span>
                    Doanh nghiệp đối tác đã ký thoả thuận tiếp nhận sinh viên thực tập với UTEHY. Nhà trường hỗ trợ sinh viên trong suốt kỳ thực tập.
                  </span>
                </p>
              )}
            </div>
          </aside>

          {/* Nội dung tin */}
          <article className="panel job-detail__body">
            <section className="job-detail__section">
              <h2 className="display">Mô tả công việc</h2>
              <div className="job-detail__text">{job.description}</div>
            </section>

            {job.skills?.length > 0 && (
              <section className="job-detail__section">
                <h2 className="display">Kỹ năng cần có</h2>
                <SkillTags skills={job.skills} />
              </section>
            )}

            {job.requirements && (
              <section className="job-detail__section">
                <h2 className="display">Yêu cầu ứng viên</h2>
                <div className="job-detail__text">{job.requirements}</div>
              </section>
            )}

            {job.benefits && (
              <section className="job-detail__section">
                <h2 className="display">Quyền lợi được hưởng</h2>
                <div className="job-detail__text">{job.benefits}</div>
              </section>
            )}

            <section className="job-detail__howto">
              <h2>Cách ứng tuyển</h2>
              {job.source_url && (
                <p>
                  <strong>Tin mô phỏng.</strong> Nội dung lấy từ tin tuyển dụng công khai của {job.company_name}. Hồ sơ nộp ở đây chỉ tới tài khoản
                  mô phỏng trên hệ thống, không tới công ty. Muốn ứng tuyển thật, hãy <a href={job.source_url} target="_blank" rel="noopener noreferrer">mở tin gốc</a>.
                </p>
              )}
              {!job.source_url && <p>
                Bấm <strong>Ứng tuyển ngay</strong>, chọn CV đã tạo trên hệ thống và viết vài dòng gửi nhà tuyển dụng.
                Hồ sơ được chuyển thẳng tới bộ phận nhân sự của <strong>{job.company_name}</strong>; bạn theo dõi kết quả ở mục <em>Việc làm đã ứng tuyển</em>.
              </p>}
            </section>
          </article>

          {/* Related Jobs */}
          {relatedJobs.length > 0 && (
            <section className="job-detail__related">
              <div className="job-detail__related-head">
                <h2 className="display">Việc làm tương tự cùng ngành</h2>
                <Link to={`/jobs?category_id=${job.category_id}`}>Xem thêm</Link>
              </div>
              {relatedJobs.map((rj) => (
                <JobCard
                  key={rj.id}
                  job={rj}
                  onSelect={(targetJob) => navigate(`/jobs/${targetJob.id}`)}
                />
              ))}
            </section>
          )}
        </div>
      </div>

      {/* Apply Modal */}
      <ApplyModal
        visible={applyModalOpen}
        job={job}
        onClose={() => setApplyModalOpen(false)}
        onSuccess={() => {
          fetchJobDetail();
        }}
      />
    </div>
  );
}
