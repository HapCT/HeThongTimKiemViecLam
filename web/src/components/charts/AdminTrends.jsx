import { useEffect, useState } from 'react';
import { Skeleton, message } from 'antd';
import api from '../../api/client';
import { CHART } from '../../utils/chartTheme';
import EmptyState from '../ui/EmptyState';
import RangeFilter from './RangeFilter';
import WeeklyBarChart from './WeeklyBarChart';
import MeterList from './MeterList';
import './charts.css';

const SIGNUP_SERIES = [
  { key: 'candidates', label: 'Sinh viên', color: CHART.series1 },
  { key: 'companies', label: 'Doanh nghiệp', color: CHART.series2 }
];
const JOB_SERIES = [{ key: 'jobs', label: 'Tin mới', color: CHART.series1 }];
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);

// Thống kê toàn hệ thống cho admin, theo khoảng thời gian chọn ở trên
export default function AdminTrends() {
  const [weeks, setWeeks] = useState(8);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await api.get(`/stats/admin/trends?weeks=${weeks}`);
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) message.error(err.message || 'Không tải được số liệu thống kê');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [weeks]);

  if (!data) {
    return <section className="panel" style={{ marginBottom: 24 }}><Skeleton active paragraph={{ rows: 6 }} /></section>;
  }

  const { review } = data;
  const newCandidates = sum(data.signupsByWeek, 'candidates');
  const newCompanies = sum(data.signupsByWeek, 'companies');

  return (
    <section aria-labelledby="atrend-title">
      <h2 id="atrend-title" className="panel__title">Diễn biến theo thời gian</h2>
      <RangeFilter value={weeks} onChange={setWeeks} />

      <div className={`chart-grid${loading ? ' is-refetching' : ''}`}>
        <section className="panel">
          <h3 className="panel__title">Tài khoản mới theo tuần</h3>
          <p className="chart-panel__sub">{newCandidates} sinh viên và {newCompanies} doanh nghiệp trong {data.weeks} tuần</p>
          <WeeklyBarChart data={data.signupsByWeek} series={SIGNUP_SERIES} caption="Số tài khoản sinh viên và doanh nghiệp mới mỗi tuần" />
        </section>

        <section className="panel">
          <h3 className="panel__title">Tin tuyển dụng mới theo tuần</h3>
          <p className="chart-panel__sub">{review.total} tin đăng trong {data.weeks} tuần</p>
          <WeeklyBarChart data={data.jobsByWeek} series={JOB_SERIES} caption="Số tin tuyển dụng mới mỗi tuần" />
        </section>

        <section className="panel">
          <h3 className="panel__title">Ngành có nhiều tin mới</h3>
          {data.topCategories.length === 0 ? (
            <EmptyState title="Chưa có tin nào trong khoảng này" />
          ) : (
            <MeterList
              items={data.topCategories.slice(0, 6).map((c) => ({ key: c.name, label: c.name, value: c.count }))}
              ariaLabel="Số tin mới theo ngành"
            />
          )}
        </section>

        <section className="panel">
          <h3 className="panel__title">Kiểm duyệt tin</h3>
          <p className="atrend__rate">
            <span className="display">{review.approval_rate === null ? '–' : `${review.approval_rate.toLocaleString('vi-VN')}%`}</span>
            tin đã xét được duyệt
          </p>
          <MeterList
            max={Math.max(1, review.total)}
            ariaLabel="Trạng thái kiểm duyệt tin mới"
            items={[
              { key: 'approved', label: 'Đã duyệt', value: review.approved },
              { key: 'rejected', label: 'Từ chối', value: review.rejected },
              { key: 'pending', label: 'Đang chờ', value: review.pending }
            ]}
          />
        </section>
      </div>
    </section>
  );
}
