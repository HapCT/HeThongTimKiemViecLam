import { useEffect, useState } from 'react';
import { Table, Skeleton, message } from 'antd';
import api from '../../api/client';
import { CHART } from '../../utils/chartTheme';
import StatusTag from '../ui/StatusTag';
import EmptyState from '../ui/EmptyState';
import RangeFilter from './RangeFilter';
import WeeklyBarChart from './WeeklyBarChart';
import MeterList from './MeterList';
import './charts.css';

const SERIES = [{ key: 'applications', label: 'Hồ sơ', color: CHART.series1 }];
const fmtPct = (v) => (v === null || v === undefined ? '–' : `${v.toLocaleString('vi-VN')}%`);

// Thống kê của doanh nghiệp: hồ sơ theo tuần, phễu tuyển dụng, từng tin
export default function CompanyTrends() {
  const [weeks, setWeeks] = useState(8);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await api.get(`/stats/company/trends?weeks=${weeks}`);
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

  const total = data.funnel[0].count;
  const funnelItems = data.funnel.map((s, i) => ({
    key: s.stage,
    label: s.label,
    value: s.count,
    note: i === 0 ? null : fmtPct(s.share)
  }));

  const jobColumns = [
    { title: 'Tin tuyển dụng', dataIndex: 'title', key: 'title', render: (t, r) => <span className="ctrend__job">{t}{' '}<StatusTag kind="job" status={r.status} /></span> },
    { title: 'Hồ sơ trong khoảng', dataIndex: 'applications', key: 'applications', align: 'right', sorter: (a, b) => a.applications - b.applications, defaultSortOrder: 'descend' },
    { title: 'Lượt xem', dataIndex: 'view_count', key: 'view_count', align: 'right', sorter: (a, b) => a.view_count - b.view_count },
    { title: 'Tỉ lệ nộp', dataIndex: 'apply_rate', key: 'apply_rate', align: 'right', render: fmtPct, sorter: (a, b) => (a.apply_rate ?? -1) - (b.apply_rate ?? -1) },
    { title: 'Điểm AI TB', dataIndex: 'avg_match', key: 'avg_match', align: 'right', render: (v, r) => (v === null ? '–' : `${v} (${r.scored})`), sorter: (a, b) => (a.avg_match ?? -1) - (b.avg_match ?? -1) }
  ];

  return (
    <section aria-labelledby="ctrend-title" className="ctrend">
      <h2 id="ctrend-title" className="panel__title">Thống kê tuyển dụng</h2>
      <RangeFilter value={weeks} onChange={setWeeks} />

      <div className={`chart-grid${loading ? ' is-refetching' : ''}`}>
        <section className="panel">
          <h3 className="panel__title">Hồ sơ nhận theo tuần</h3>
          <p className="chart-panel__sub">{total} hồ sơ trong {data.weeks} tuần gần nhất</p>
          <WeeklyBarChart data={data.applicationsByWeek} series={SERIES} caption={`Số hồ sơ nhận được mỗi tuần, ${data.weeks} tuần gần nhất`} />
        </section>

        <section className="panel">
          <h3 className="panel__title">Phễu tuyển dụng</h3>
          <p className="chart-panel__sub">Số hồ sơ đi tới từng bước, phần trăm so với số đã nộp</p>
          {total === 0 ? (
            <EmptyState title="Chưa có hồ sơ trong khoảng này" description="Chọn khoảng thời gian dài hơn ở phía trên." />
          ) : (
            <>
              <MeterList items={funnelItems} max={total} ariaLabel="Phễu tuyển dụng" />
              <p className="ctrend__match">
                {data.match.average === null
                  ? 'Chưa có hồ sơ nào được AI chấm độ phù hợp.'
                  : <>Điểm phù hợp AI trung bình <strong>{data.match.average}</strong>/100, tính trên {data.match.scored}/{data.match.total} hồ sơ đã chấm.</>}
              </p>
            </>
          )}
        </section>

        <section className="panel chart-panel__wide">
          <h3 className="panel__title">Từng tin tuyển dụng</h3>
          <p className="chart-panel__sub">Lượt xem và tỉ lệ nộp tính từ khi đăng tin; số hồ sơ tính trong khoảng đã chọn</p>
          <Table
            size="small"
            rowKey="id"
            columns={jobColumns}
            dataSource={data.jobs}
            pagination={false}
            scroll={{ x: 'max-content' }}
            locale={{ emptyText: 'Chưa có tin tuyển dụng nào' }}
          />
        </section>
      </div>
    </section>
  );
}
