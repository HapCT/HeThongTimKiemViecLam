import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Input, Select, Button, Skeleton, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import api from '../api/client';
import JobCard from '../components/JobCard';
import DeadlineStamp from '../components/ui/DeadlineStamp';
import CompanyMark from '../components/ui/CompanyMark';
import { useAuth } from '../context/AuthContext';
import './HomePage.css';

const LOCATIONS = ['Hà Nội', 'Hưng Yên', 'TP. Hồ Chí Minh', 'Đà Nẵng'];
const QUICK_SEARCHES = [
  { label: 'Ở Hưng Yên', query: { location: 'Hưng Yên' } },
  { label: 'Ở Hà Nội', query: { location: 'Hà Nội' } },
  { label: 'ReactJS', query: { keyword: 'React' } },
  { label: 'Java', query: { keyword: 'Java' } },
  { label: 'UI/UX', query: { keyword: 'UI/UX' } }
];

const toQuery = (obj) => new URLSearchParams(Object.entries(obj).filter(([, v]) => v)).toString();

export default function HomePage() {
  const navigate = useNavigate();
  const { isCandidate } = useAuth();
  const [recommended, setRecommended] = useState([]);
  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState();
  const [categories, setCategories] = useState([]);
  const [latestJobs, setLatestJobs] = useState([]);
  const [closingJobs, setClosingJobs] = useState([]);
  const [openJobCount, setOpenJobCount] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  async function fetchHomeData() {
    setLoading(true);
    try {
      const [catsRes, latestRes, closingRes, compsRes] = await Promise.all([
        api.get('/categories'),
        api.get('/jobs?limit=6'),
        api.get('/jobs?limit=5&sort=deadline'),
        api.get('/companies')
      ]);
      setCategories(catsRes?.data || []);
      setLatestJobs(latestRes?.data?.jobs || []);
      setOpenJobCount(latestRes?.data?.pagination?.total ?? null);
      setClosingJobs(closingRes?.data?.jobs || []);
      setCompanies(compsRes?.data || []);
    } catch (err) {
      message.error(err.message || 'Không tải được trang chủ. Tải lại trang để thử lại.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHomeData();
  }, []);

  // Gợi ý theo ngành học, tỉnh và cảnh báo đã lưu (chỉ sinh viên)
  useEffect(() => {
    if (!isCandidate) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/job-alerts/recommendations?limit=4');
        if (!cancelled) setRecommended(res?.data || []);
      } catch {
        // Không có gợi ý thì ẩn mục, không làm hỏng trang chủ
      }
    })();
    return () => { cancelled = true; };
  }, [isCandidate]);

  const handleSearch = (e) => {
    e?.preventDefault();
    navigate(`/jobs?${toQuery({ keyword: keyword.trim(), location })}`);
  };

  const hiringCompanies = companies.filter((c) => Number(c.active_jobs_count) > 0);
  const activeCategories = [...categories].sort((a, b) => (b.job_count || 0) - (a.job_count || 0));

  return (
    <div className="home">
      {/* Hero: tìm kiếm + bảng tin sắp đóng đơn */}
      <section className="home-hero">
        <div className="app-container home-hero__grid">
          <div className="home-hero__intro">
            <h1 className="home-hero__title display">Tìm chỗ thực tập trước khi hết hạn nộp</h1>
            <p className="home-hero__lead">
              {openJobCount === null
                ? 'Tin tuyển dụng từ các doanh nghiệp liên kết với Khoa Công nghệ Thông tin, UTEHY.'
                : `${openJobCount} tin đang nhận hồ sơ từ ${hiringCompanies.length} doanh nghiệp. Mọi tin đều được Khoa Công nghệ Thông tin duyệt trước khi đăng.`}
            </p>

            <form className="home-search" onSubmit={handleSearch} role="search">
              <Input
                size="large"
                prefix={<SearchOutlined />}
                placeholder="Vị trí hoặc kỹ năng, ví dụ: React, Java, kiểm thử"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                aria-label="Từ khoá"
                className="home-search__keyword"
              />
              <Select
                size="large"
                placeholder="Mọi địa điểm"
                value={location}
                onChange={setLocation}
                allowClear
                options={LOCATIONS.map((l) => ({ value: l, label: l }))}
                aria-label="Địa điểm"
                className="home-search__location"
              />
              <Button size="large" type="primary" htmlType="submit" className="home-search__submit">
                Tìm việc
              </Button>
            </form>

            <div className="home-quick">
              <span>Tìm nhanh:</span>
              {QUICK_SEARCHES.map((q) => (
                <Link key={q.label} to={`/jobs?${toQuery(q.query)}`}>{q.label}</Link>
              ))}
            </div>
          </div>

          <aside className="closing-board" aria-labelledby="closing-board-title">
            <div className="closing-board__head">
              <h2 id="closing-board-title" className="display">Sắp đóng đơn</h2>
              <Link to="/jobs">Tất cả tin</Link>
            </div>
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} title={false} />
            ) : closingJobs.length === 0 ? (
              <p className="closing-board__empty">Chưa có tin nào đang mở. Quay lại sau nhé.</p>
            ) : (
              <ol className="closing-board__list">
                {closingJobs.map((job, i) => (
                  <li key={job.id} style={{ '--i': i }}>
                    <Link to={`/jobs/${job.id}`} className="closing-board__row">
                      <DeadlineStamp deadline={job.deadline} size="sm" />
                      <span className="closing-board__text">
                        <strong>{job.title}</strong>
                        <span>{job.company_name}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      </section>

      {/* Ngành nghề */}
      <section className="home-section">
        <div className="app-container">
          <div className="home-section__head">
            <h2 className="display">Theo ngành học</h2>
          </div>
          {loading ? (
            <Skeleton active paragraph={{ rows: 3 }} title={false} />
          ) : (
            <ul className="category-list">
              {activeCategories.map((cat) => (
                <li key={cat.id}>
                  <Link to={`/jobs?category_id=${cat.id}`} className={Number(cat.job_count) ? '' : 'is-empty'}>
                    <span>{cat.name}</span>
                    <span className="category-list__count">
                      {Number(cat.job_count) ? `${cat.job_count} tin` : 'Chưa có tin'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {isCandidate && recommended.length > 0 && (
        <section className="home-section">
          <div className="app-container">
            <div className="home-section__head">
              <h2 className="display">Gợi ý cho bạn</h2>
              <Link to="/candidate/saved">Cảnh báo việc mới</Link>
            </div>
            <div className="home-jobs">
              {recommended.map((job) => <JobCard key={job.id} job={job} reason={job.recommend_reasons.join('; ')} />)}
            </div>
          </div>
        </section>
      )}

      {/* Tin mới */}
      <section className="home-section">
        <div className="app-container">
          <div className="home-section__head">
            <h2 className="display">Tin mới đăng</h2>
            <Link to="/jobs">Xem tất cả việc làm</Link>
          </div>
          {loading ? (
            <Skeleton active paragraph={{ rows: 8 }} title={false} />
          ) : latestJobs.length === 0 ? (
            <p className="home-empty">Chưa có tin tuyển dụng nào đang mở.</p>
          ) : (
            <div className="home-jobs">
              {latestJobs.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
          )}
        </div>
      </section>

      {/* Doanh nghiệp */}
      <section className="home-section home-section--last">
        <div className="app-container">
          <div className="home-section__head">
            <h2 className="display">Doanh nghiệp đang tuyển</h2>
            <Link to="/companies">Tất cả doanh nghiệp</Link>
          </div>
          {loading ? (
            <Skeleton active paragraph={{ rows: 2 }} title={false} />
          ) : (
            <ul className="company-strip">
              {hiringCompanies.map((comp) => (
                <li key={comp.id}>
                  <Link to={`/companies/${comp.id}`}>
                    <CompanyMark name={comp.name} logoUrl={comp.logo_url} size={44} />
                    <span className="company-strip__text">
                      <strong>{comp.name}</strong>
                      <span>{comp.active_jobs_count} tin đang mở</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
