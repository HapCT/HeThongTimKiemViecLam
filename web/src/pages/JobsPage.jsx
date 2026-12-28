import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Input,
  Select,
  Radio,
  Checkbox,
  Segmented,
  Pagination,
  Skeleton,
  Button,
  message
} from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import api from '../api/client';
import JobCard from '../components/JobCard';
import SaveAlertButton from '../components/SaveAlertButton';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import { JOB_TYPE_LABELS } from '../utils/jobFormat';
import './JobsPage.css';

const { Option } = Select;

const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'deadline', label: 'Sắp hết hạn' }
];

export default function JobsPage() {
  const { isCandidate } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState(searchParams.get('keyword') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [jobType, setJobType] = useState(searchParams.get('job_type') || '');
  const [salaryFilter, setSalaryFilter] = useState('');
  const [maxDuration, setMaxDuration] = useState('');
  const [supportsReport, setSupportsReport] = useState(false);
  const [sort, setSort] = useState(searchParams.get('sort') === 'deadline' ? 'deadline' : 'newest');
  const [page, setPage] = useState(1);

  const [jobs, setJobs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  async function fetchCategories() {
    try {
      const res = await api.get('/categories');
      if (res?.data) setCategories(res.data);
    } catch (e) {
      console.warn('Lỗi khi tải danh mục:', e.message);
    }
  }

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchJobs() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (keyword) params.append('keyword', keyword);
      if (categoryId) params.append('category_id', categoryId);
      if (location) params.append('location', location);
      if (jobType) params.append('job_type', jobType);

      if (salaryFilter === 'under_5m') {
        params.append('max_salary', 5000000);
      } else if (salaryFilter === '5m_10m') {
        params.append('min_salary', 5000000);
        params.append('max_salary', 10000000);
      } else if (salaryFilter === 'above_10m') {
        params.append('min_salary', 10000000);
      }

      if (maxDuration) params.append('max_duration', maxDuration);
      if (supportsReport) params.append('supports_report', 1);

      if (sort === 'deadline') params.append('sort', 'deadline');

      params.append('page', page);
      params.append('limit', 8);

      const res = await api.get(`/jobs?${params.toString()}`);
      if (res?.data) {
        setJobs(res.data.jobs);
        setTotal(res.data.pagination.total);
      }
    } catch (err) {
      console.error(err);
      message.error(err.message || 'Không thể tải danh sách việc làm, vui lòng thử lại');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchJobs();
  }, [keyword, categoryId, location, jobType, salaryFilter, maxDuration, supportsReport, sort, page]);

  // Thứ tự sắp xếp ghi lên URL để chia sẻ/quay lại vẫn giữ
  const handleSortChange = (value) => {
    setSort(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value === 'deadline') next.set('sort', 'deadline');
    else next.delete('sort');
    setSearchParams(next, { replace: true });
  };

  // Đổi bộ lọc thì về trang 1, kẻo đang ở trang sau mà kết quả ít đi lại thấy danh sách trống
  const changeFilter = (setFilter) => (value) => {
    setFilter(value);
    setPage(1);
  };

  // Bấm nhãn kỹ năng trên thẻ tin: tìm theo kỹ năng đó, giữ các bộ lọc khác
  const handleSkill = (skill) => {
    changeFilter(setKeyword)(skill);
    window.scrollTo(0, 0);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setCategoryId('');
    setLocation('');
    setJobType('');
    setSalaryFilter('');
    setMaxDuration('');
    setSupportsReport(false);
    setPage(1);
    // Đặt lại bộ lọc, giữ nguyên cách sắp xếp
    setSearchParams(sort === 'deadline' ? { sort: 'deadline' } : {});
  };

  return (
    <div className="page jobs-page">
      <div className="app-container">
        <PageHeader
          title="Tìm việc làm và thực tập"
          description="Lọc theo ngành, địa điểm, hình thức và mức lương."
        />

        <div className="jobs-page__layout">
          <aside className="panel jobs-page__filters" aria-label="Bộ lọc tìm kiếm">
            <div className="jobs-page__filters-head">
              <h2 className="panel__title">Bộ lọc</h2>
              <Button type="link" size="small" onClick={handleResetFilters} className="jobs-page__reset">
                Đặt lại
              </Button>
            </div>

            <div className="jobs-page__field">
              <label className="jobs-page__label" htmlFor="jobs-keyword">Từ khoá</label>
              <Input
                id="jobs-keyword"
                prefix={<SearchOutlined className="jobs-page__icon" />}
                placeholder="Tiêu đề, kỹ năng..."
                value={keyword}
                onChange={(e) => changeFilter(setKeyword)(e.target.value)}
                allowClear
              />
            </div>

            <div className="jobs-page__field">
              <span className="jobs-page__label">Ngành nghề</span>
              <Select
                placeholder="Tất cả ngành nghề"
                value={categoryId || undefined}
                onChange={changeFilter(setCategoryId)}
                allowClear
                aria-label="Ngành nghề"
                className="jobs-page__select"
              >
                {categories.map((c) => (
                  <Option key={c.id} value={c.id}>
                    {c.name}
                  </Option>
                ))}
              </Select>
            </div>

            <div className="jobs-page__field">
              <span className="jobs-page__label">Địa điểm</span>
              <Select
                placeholder="Tất cả địa điểm"
                value={location || undefined}
                onChange={changeFilter(setLocation)}
                allowClear
                aria-label="Địa điểm"
                className="jobs-page__select"
              >
                <Option value="Hà Nội">Hà Nội</Option>
                <Option value="Hưng Yên">Hưng Yên</Option>
                <Option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</Option>
                <Option value="Đà Nẵng">Đà Nẵng</Option>
              </Select>
            </div>

            <div className="jobs-page__field">
              <span className="jobs-page__label">Hình thức làm việc</span>
              <Radio.Group
                value={jobType}
                onChange={(e) => changeFilter(setJobType)(e.target.value)}
                className="jobs-page__radios"
              >
                <Radio value="">Tất cả hình thức</Radio>
                <Radio value="internship">{JOB_TYPE_LABELS.internship}</Radio>
                <Radio value="full_time">{JOB_TYPE_LABELS.full_time}</Radio>
                <Radio value="part_time">{JOB_TYPE_LABELS.part_time}</Radio>
              </Radio.Group>
            </div>

            <div className="jobs-page__field">
              <span className="jobs-page__label">Mức lương, trợ cấp</span>
              <Radio.Group
                value={salaryFilter}
                onChange={(e) => changeFilter(setSalaryFilter)(e.target.value)}
                className="jobs-page__radios"
              >
                <Radio value="">Tất cả mức lương</Radio>
                <Radio value="under_5m">Dưới 5 triệu</Radio>
                <Radio value="5m_10m">Từ 5 đến 10 triệu</Radio>
                <Radio value="above_10m">Trên 10 triệu</Radio>
              </Radio.Group>
            </div>

            <div className="jobs-page__field">
              <span className="jobs-page__label">Thông tin thực tập</span>
              <Select
                value={maxDuration}
                onChange={changeFilter(setMaxDuration)}
                aria-label="Thời lượng thực tập"
                className="jobs-page__select"
                options={[
                  { value: '', label: 'Mọi thời lượng' },
                  { value: 2, label: 'Đến 2 tháng' },
                  { value: 3, label: 'Đến 3 tháng' },
                  { value: 6, label: 'Đến 6 tháng' }
                ]}
              />
              <Checkbox
                checked={supportsReport}
                onChange={(e) => changeFilter(setSupportsReport)(e.target.checked)}
                className="jobs-page__check"
              >
                Có hỗ trợ làm báo cáo
              </Checkbox>
            </div>
          </aside>

          <section className="jobs-page__results" aria-label="Kết quả tìm kiếm">
            <div className="jobs-page__toolbar">
              <p className="jobs-page__count" aria-live="polite">
                {loading ? 'Đang tìm...' : <><strong>{total}</strong> tin phù hợp</>}
              </p>
              <div className="jobs-page__toolbar-actions">
                {isCandidate && (
                  <SaveAlertButton
                    keyword={keyword}
                    location={location}
                    jobType={jobType}
                    categoryId={categoryId}
                    salaryFilter={salaryFilter}
                  />
                )}
                <Segmented
                  options={SORT_OPTIONS}
                  value={sort}
                  onChange={handleSortChange}
                  aria-label="Sắp xếp"
                />
              </div>
            </div>
            {isCandidate && (maxDuration || supportsReport) && (
              <p className="jobs-page__alert-note">
                Báo tin mới chưa tính thời lượng và hỗ trợ báo cáo, chỉ theo các bộ lọc còn lại.
              </p>
            )}

            {loading ? (
              <Skeleton active paragraph={{ rows: 8 }} title={false} />
            ) : jobs.length === 0 ? (
              <EmptyState
                title="Không có tin nào khớp bộ lọc"
                description="Bỏ bớt điều kiện lọc hoặc thử từ khoá ngắn hơn, ví dụ tên một kỹ năng."
                action={
                  <Button type="primary" onClick={handleResetFilters}>
                    Xoá bộ lọc
                  </Button>
                }
              />
            ) : (
              <>
                <div className="jobs-page__list">
                  {jobs.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      onSelect={(j) => navigate(`/jobs/${j.id}`)}
                      onSkill={handleSkill}
                    />
                  ))}
                </div>

                <div className="jobs-page__pagination">
                  <Pagination
                    current={page}
                    total={total}
                    pageSize={8}
                    onChange={(p) => setPage(p)}
                    showSizeChanger={false}
                  />
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
