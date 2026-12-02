import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Input,
  Skeleton,
  Button,
  message
} from 'antd';
import {
  SearchOutlined,
  EnvironmentOutlined
} from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import CompanyMark from '../components/ui/CompanyMark';
import './CompaniesPage.css';

export default function CompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');

  async function fetchCompanies() {
    setLoading(true);
    try {
      const res = await api.get(`/companies?keyword=${encodeURIComponent(keyword)}`);
      if (res?.data) setCompanies(res.data);
    } catch (err) {
      console.error(err);
      message.error(err.message || 'Không thể tải danh sách doanh nghiệp, vui lòng thử lại');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchCompanies();
  }, [keyword]);

  return (
    <div className="page companies-page">
      <div className="app-container">
        <PageHeader
          title="Doanh nghiệp tuyển dụng"
          description="Các doanh nghiệp đang nhận sinh viên UTEHY thực tập và làm việc."
          actions={
            <Input
              prefix={<SearchOutlined className="companies-page__icon" />}
              placeholder="Tìm theo tên công ty..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="companies-page__search"
              aria-label="Tìm theo tên công ty"
              allowClear
            />
          }
        />

        {loading ? (
          <Skeleton active paragraph={{ rows: 6 }} title={false} />
        ) : companies.length === 0 ? (
          <EmptyState
            title="Không tìm thấy doanh nghiệp nào"
            description="Kiểm tra lại chính tả hoặc thử một phần tên công ty."
            action={
              <Button type="primary" onClick={() => setKeyword('')}>
                Xem tất cả doanh nghiệp
              </Button>
            }
          />
        ) : (
          <ul className="companies-page__grid">
            {companies.map((comp) => {
              const openJobs = Number(comp.active_jobs_count) || 0;
              return (
                <li key={comp.id}>
                  <Link to={`/companies/${comp.id}`} className="companies-page__card hover-lift">
                    <div className="companies-page__head">
                      <CompanyMark name={comp.name} logoUrl={comp.logo_url} size={52} />
                      <div className="companies-page__titles">
                        <h2 className="companies-page__name display">{comp.name}</h2>
                        <span className="companies-page__industry">{comp.industry || 'Công nghệ'}</span>
                        {Boolean(comp.is_partner) && <span className="companies-page__partner">Đối tác của khoa</span>}
                      </div>
                    </div>

                    <p className="companies-page__desc">
                      {comp.description || 'Chưa có mô tả chi tiết.'}
                    </p>

                    <div className="companies-page__foot">
                      <span className="companies-page__place">
                        <EnvironmentOutlined />
                        {comp.address ? comp.address.split(',').pop() : 'Toàn quốc'}
                      </span>
                      <span className={`companies-page__jobs${openJobs ? '' : ' is-empty'}`}>
                        {openJobs ? `${openJobs} tin đang mở` : 'Chưa có tin đang mở'}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
