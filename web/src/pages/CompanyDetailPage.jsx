import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Button,
  Breadcrumb,
  Skeleton,
  message,
  Tooltip,
  Rate,
  List,
  Avatar,
  Form,
  Input,
  Modal,
  Image
} from 'antd';
import {
  EnvironmentOutlined,
  GlobalOutlined,
  PhoneOutlined,
  ShareAltOutlined,
  ArrowLeftOutlined,
  CheckCircleFilled,
  SafetyCertificateOutlined,
  CommentOutlined,
  CheckOutlined,
  PlusOutlined
} from '@ant-design/icons';
import api from '../api/client';
import JobCard from '../components/JobCard';
import CompanyMark from '../components/ui/CompanyMark';
import EmptyState from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import './CompanyDetailPage.css';

const { TextArea } = Input;
// Công ty nhiều tin (50) thì hiện dần, tránh vẽ hết một lúc
const JOBS_STEP = 10;

export default function CompanyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isCandidate, isAuthenticated } = useAuth();

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);
  const [shownJobs, setShownJobs] = useState(JOBS_STEP);

  // Khách bấm thì sang đăng nhập; doanh nghiệp/admin không thấy nút
  const toggleFollow = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setFollowBusy(true);
    try {
      const res = company.is_following
        ? await api.delete(`/companies/${company.id}/follow`)
        : await api.post(`/companies/${company.id}/follow`);
      setCompany((c) => ({ ...c, ...res.data }));
      if (res.data.is_following) message.success('Bạn sẽ nhận thông báo khi công ty có tin mới');
    } catch (err) {
      message.error(err.message);
    } finally {
      setFollowBusy(false);
    }
  };

  // Reviews states
  const [reviewsData, setReviewsData] = useState({ avg_rating: null, total_reviews: 0, reviews: [] });
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewForm] = Form.useForm();

  useEffect(() => {
    if (id) {
      window.scrollTo(0, 0);
      fetchCompanyDetail();
      fetchReviews();
    }
  }, [id]);

  async function fetchCompanyDetail() {
    setLoading(true);
    try {
      const res = await api.get(`/companies/${id}`);
      if (res?.data) {
        setCompany(res.data);
      }
    } catch (err) {
      console.error('Fetch company error:', err);
      message.error('Không thể tải thông tin doanh nghiệp');
    } finally {
      setLoading(false);
    }
  }

  async function fetchReviews() {
    try {
      const res = await api.get(`/companies/${id}/reviews`);
      if (res?.data) {
        setReviewsData(res.data);
      }
    } catch (err) {
      console.error('Fetch reviews error:', err);
    }
  }

  const handleReviewSubmit = async (values) => {
    setReviewSubmitting(true);
    try {
      const res = await api.post(`/companies/${id}/reviews`, {
        rating: values.rating,
        comment: values.comment
      });
      message.success(res.message || 'Gửi đánh giá thành công!');
      setReviewModalOpen(false);
      reviewForm.resetFields();
      fetchReviews();
    } catch (err) {
      message.error(err.message || 'Lỗi khi gửi đánh giá');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    message.success('Đã sao chép liên kết trang doanh nghiệp vào bộ nhớ tạm!');
  };

  if (loading) {
    return (
      <div className="page company-detail">
        <div className="app-container">
          <Skeleton active paragraph={{ rows: 12 }} />
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="page company-detail">
        <div className="app-container">
          <EmptyState
            title="Không tìm thấy doanh nghiệp này"
            description="Doanh nghiệp có thể đã bị xoá hoặc đường dẫn không đúng."
            action={
              <Button type="primary" onClick={() => navigate('/companies')}>
                Quay lại danh sách doanh nghiệp
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const jobs = company.jobs || [];

  return (
    <div className="page company-detail">
      <div className="app-container">
        {/* Breadcrumb & Navigation */}
        <div className="company-detail__nav">
          <Breadcrumb
            className="company-detail__crumbs"
            items={[
              { title: <Link to="/">Trang chủ</Link> },
              { title: <Link to="/companies">Doanh nghiệp</Link> },
              { title: <span className="company-detail__crumb-current">{company.name}</span> }
            ]}
          />
          <Button
            type="link"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/companies')}
            className="company-detail__back"
          >
            Quay lại danh sách doanh nghiệp
          </Button>
        </div>

        {/* Đầu trang doanh nghiệp */}
        <header className={`panel company-detail__head${company.cover_url ? ' has-cover' : ''}`}>
          {company.cover_url && (
            <div className="company-detail__cover">
              <img src={company.cover_url} alt="" />
            </div>
          )}
          <div className="company-detail__identity">
            <CompanyMark name={company.name} logoUrl={company.logo_url} size={72} />
            <div className="company-detail__titles">
              <h1 className="company-detail__name display">{company.name}</h1>
              <p className="company-detail__meta">
                {Boolean(company.is_partner) && (
                  <span className="company-detail__partner">
                    <CheckCircleFilled /> Đối tác của khoa{company.partner_since ? ` từ ${company.partner_since}` : ''}
                  </span>
                )}
                {company.industry && <span>{company.industry}</span>}
                {company.address && (
                  <span><EnvironmentOutlined /> {company.address.split(',').pop() || company.address}</span>
                )}
              </p>
            </div>
          </div>

          <div className="company-detail__actions">
            {(isCandidate || !isAuthenticated) && (
              <Button
                type={company.is_following ? 'default' : 'primary'}
                icon={company.is_following ? <CheckOutlined /> : <PlusOutlined />}
                loading={followBusy}
                onClick={toggleFollow}
                aria-pressed={Boolean(company.is_following)}
              >
                {company.is_following ? 'Đang quan tâm' : 'Quan tâm'}
                {company.follower_count > 0 && <span className="company-detail__followers">{company.follower_count}</span>}
              </Button>
            )}
            {company.website && (
              <Button
                icon={<GlobalOutlined />}
                href={company.website}
                target="_blank"
                rel="noreferrer"
              >
                Truy cập website
              </Button>
            )}
            {company.phone && (
              <Button icon={<PhoneOutlined />} href={`tel:${company.phone}`}>
                Gọi hotline
              </Button>
            )}
            <Tooltip title="Chia sẻ trang doanh nghiệp">
              <Button icon={<ShareAltOutlined />} onClick={handleShare} aria-label="Sao chép liên kết" />
            </Tooltip>
          </div>

          <dl className="company-detail__facts">
            <div>
              <dt>Vị trí đang tuyển</dt>
              <dd className="display company-detail__count">{jobs.length}</dd>
            </div>
            <div>
              <dt>Sinh viên đã trúng tuyển</dt>
              <dd className="display company-detail__count">{company.hired_count ?? 0}</dd>
            </div>
            <div>
              <dt>Người quan tâm</dt>
              <dd className="display company-detail__count">{company.follower_count ?? 0}</dd>
            </div>
            <div>
              <dt>Quy mô nhân sự</dt>
              <dd>{company.size || 'Chưa cập nhật'}</dd>
            </div>
          </dl>
        </header>

        <div className="company-detail__layout">
          <div className="company-detail__main">
            {/* About Section */}
            <section className="panel company-detail__about">
              <h2 className="panel__title">Giới thiệu</h2>
              <div className="company-detail__text">
                {company.description || 'Doanh nghiệp chưa thêm phần giới thiệu.'}
              </div>
              {company.source_url && (
                <p className="company-detail__source">
                  Tài khoản mô phỏng, không do công ty quản lý. Thông tin lấy từ <a href={company.source_url} target="_blank" rel="noopener noreferrer">trang tuyển dụng công khai</a>.
                </p>
              )}
            </section>

            {company.photos?.length > 0 && (
              <section className="panel company-detail__photos">
                <h2 className="panel__title">Hình ảnh</h2>
                <Image.PreviewGroup>
                  <div className="company-detail__gallery">
                    {company.photos.map((photo) => (
                      <figure key={photo.id}>
                        <Image src={photo.url} alt={photo.caption || `Ảnh của ${company.name}`} />
                        {photo.caption && <figcaption>{photo.caption}</figcaption>}
                      </figure>
                    ))}
                  </div>
                </Image.PreviewGroup>
              </section>
            )}

            {/* Active Recruitment Jobs */}
            <section className="company-detail__jobs">
              <div className="company-detail__section-head">
                <h2 className="display">Vị trí đang tuyển ({jobs.length})</h2>
              </div>

              {jobs.length === 0 ? (
                <EmptyState
                  title="Doanh nghiệp chưa có tin nào đang mở"
                  description="Lưu lại trang này để quay lại sau, hoặc xem tin của các doanh nghiệp khác."
                  action={
                    <Button type="primary" onClick={() => navigate('/jobs')}>
                      Xem việc làm từ doanh nghiệp khác
                    </Button>
                  }
                />
              ) : (
                jobs.slice(0, shownJobs).map((job) => (
                  <JobCard
                    key={job.id}
                    job={{
                      ...job,
                      company_name: company.name,
                      company_logo: company.logo_url
                    }}
                    onSelect={(targetJob) => navigate(`/jobs/${targetJob.id}`)}
                  />
                ))
              )}
              {jobs.length > shownJobs && (
                <Button block onClick={() => setShownJobs((n) => n + JOBS_STEP)}>
                  Xem thêm ({jobs.length - shownJobs} tin)
                </Button>
              )}
            </section>

            {/* Student Reviews & Ratings */}
            <section className="panel company-detail__reviews">
              <div className="company-detail__reviews-head">
                <div>
                  <h2 className="panel__title">Đánh giá của thực tập sinh ({reviewsData.total_reviews})</h2>
                  {reviewsData.total_reviews > 0 && (
                    <div className="company-detail__rating">
                      <Rate disabled allowHalf value={reviewsData.avg_rating} />
                      <span>{reviewsData.avg_rating} / 5</span>
                    </div>
                  )}
                </div>

                {isCandidate && company.was_hired && (
                  <Button
                    type="primary"
                    icon={<CommentOutlined />}
                    onClick={() => {
                      reviewForm.resetFields();
                      setReviewModalOpen(true);
                    }}
                  >
                    Viết đánh giá
                  </Button>
                )}
              </div>

              {reviewsData.reviews.length === 0 ? (
                <p className="company-detail__no-reviews">
                  Chưa có nhận xét nào. Sinh viên trúng tuyển vào {company.name} qua hệ thống có thể viết đánh giá tại đây.
                </p>
              ) : (
                <List
                  className="company-detail__review-list"
                  itemLayout="horizontal"
                  dataSource={reviewsData.reviews}
                  renderItem={(rev) => (
                    <List.Item>
                      <List.Item.Meta
                        avatar={
                          <Avatar src={rev.candidate_avatar} className="company-detail__avatar">
                            {rev.candidate_name ? rev.candidate_name.charAt(0).toUpperCase() : 'S'}
                          </Avatar>
                        }
                        title={
                          <div className="company-detail__review-title">
                            <div>
                              <span className="company-detail__reviewer">{rev.candidate_name}</span>
                              <span className="company-detail__chip">{rev.university || 'UTEHY'}</span>
                            </div>
                            <span className="company-detail__review-date">
                              {new Date(rev.created_at).toLocaleDateString('vi-VN')}
                            </span>
                          </div>
                        }
                        description={
                          <div>
                            <Rate disabled value={rev.rating} className="company-detail__review-rate" />
                            <div className="company-detail__review-text">{rev.comment}</div>
                          </div>
                        }
                      />
                    </List.Item>
                  )}
                />
              )}
            </section>
          </div>

          {/* Right Column: Contact Details & Partnership Notes */}
          <aside className="company-detail__aside">
            <div className="panel">
              <h2 className="panel__title">Thông tin liên hệ</h2>
              <dl className="company-detail__contact">
                {company.address && (
                  <div>
                    <dt>Trụ sở chính</dt>
                    <dd><EnvironmentOutlined /> <span>{company.address}</span></dd>
                  </div>
                )}

                {company.website && (
                  <div>
                    <dt>Website</dt>
                    <dd>
                      <GlobalOutlined />{' '}
                      <a href={company.website} target="_blank" rel="noreferrer">
                        {company.website}
                      </a>
                    </dd>
                  </div>
                )}

                {company.phone && (
                  <div>
                    <dt>Hotline</dt>
                    <dd>
                      <PhoneOutlined /> <a href={`tel:${company.phone}`}>{company.phone}</a>
                    </dd>
                  </div>
                )}

                {company.industry && (
                  <div>
                    <dt>Lĩnh vực hoạt động</dt>
                    <dd>{company.industry}</dd>
                  </div>
                )}
              </dl>
            </div>

            {Boolean(company.is_partner) && (
              <div className="panel company-detail__partnership">
                <h2 className="company-detail__partnership-title">
                  <SafetyCertificateOutlined /> Đối tác của Khoa CNTT{company.partner_since ? ` từ ${company.partner_since}` : ''}
                </h2>
                <p>{company.partner_note || `${company.name} đã ký thoả thuận nhận sinh viên của khoa thực tập.`}</p>
              </div>
            )}

            <Button block size="large" className="company-detail__more" onClick={() => navigate('/companies')}>
              Xem các doanh nghiệp khác
            </Button>
          </aside>
        </div>
      </div>

      {/* Review Modal */}
      <Modal
        open={reviewModalOpen}
        title={<span className="display company-detail__modal-title">Đánh giá kỳ thực tập tại {company?.name}</span>}
        onCancel={() => setReviewModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          form={reviewForm}
          layout="vertical"
          initialValues={{ rating: 5 }}
          onFinish={handleReviewSubmit}
          className="company-detail__review-form"
        >
          <Form.Item
            name="rating"
            label="Mức độ hài lòng của bạn"
            rules={[{ required: true, message: 'Vui lòng chọn số sao' }]}
          >
            <Rate className="company-detail__rate-input" />
          </Form.Item>

          <Form.Item
            name="comment"
            label="Cảm nhận chi tiết"
            rules={[
              { required: true, message: 'Vui lòng nhập nhận xét' },
              { min: 5, message: 'Nhận xét phải có ít nhất 5 ký tự' }
            ]}
          >
            <TextArea
              rows={4}
              placeholder="Chia sẻ về môi trường làm việc, sự hỗ trợ của người hướng dẫn, dự án được tham gia, phụ cấp..."
            />
          </Form.Item>

          <div className="company-detail__modal-actions">
            <Button onClick={() => setReviewModalOpen(false)}>Huỷ</Button>
            <Button type="primary" htmlType="submit" loading={reviewSubmitting}>
              Gửi đánh giá
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
