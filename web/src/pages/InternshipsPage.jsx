import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Input, Table, Tabs, message } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import StatusTag from '../components/ui/StatusTag';
import { STATUS, statusText } from '../utils/statusLabels';
import { formatDay, formatScore, progressText } from '../utils/internship';
import './InternshipsPage.css';

const PAGE_SIZE = 10;

// Danh sách thực tập sinh, dùng cho doanh nghiệp (của công ty mình) và Khoa (tất cả)
export default function InternshipsPage() {
  const { isAdmin } = useAuth();
  const base = isAdmin ? '/admin/internships' : '/company/internships';
  const [filter, setFilter] = useState({ status: 'all', keyword: '', page: 1 });
  const [result, setResult] = useState({ data: [], counts: {}, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [reload, setReload] = useState(0);

  const change = (next) => {
    setLoading(true);
    setFilter((f) => ({ ...f, page: 1, ...next }));
  };

  useEffect(() => {
    let stale = false; // bỏ kết quả của bộ lọc cũ nếu nó về sau
    api.get('/internships', { params: { ...filter, limit: PAGE_SIZE } })
      .then((res) => {
        if (stale) return;
        setResult({ data: res.data, counts: res.counts, total: res.pagination.total });
        setError(null);
      })
      .catch((err) => { if (!stale) setError(err.message); })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [filter, reload]);

  // Xuất mọi dòng khớp bộ lọc, không chỉ trang đang xem
  const exportExcel = async () => {
    setExporting(true);
    try {
      const rows = [];
      let total = 1;
      for (let page = 1; rows.length < total; page++) {
        const res = await api.get('/internships', { params: { ...filter, page, limit: 100 } });
        total = res.pagination.total;
        if (res.data.length === 0) break;
        rows.push(...res.data);
      }
      if (rows.length === 0) {
        message.warning('Không có dòng nào để xuất');
        return;
      }
      const XLSX = await import('xlsx');
      const sheet = XLSX.utils.json_to_sheet(rows.map((r, i) => ({
        'STT': i + 1,
        'Sinh viên': r.candidate_name,
        'Email': r.candidate_email,
        'Ngành học': r.major || '',
        'Doanh nghiệp': r.company_name,
        'Vị trí': r.job_title,
        'Trạng thái': statusText('internship', r.status),
        'Bắt đầu': r.start_date ? formatDay(r.start_date) : '',
        'Kết thúc': r.end_date ? formatDay(r.end_date) : '',
        'Số nhật ký': r.log_count,
        'Tuần thiếu nhật ký': r.missing_logs,
        'Đã nộp báo cáo': r.has_report ? 'Có' : 'Chưa',
        'Điểm doanh nghiệp': r.company_score ?? '',
        'Điểm Khoa': r.faculty_score ?? '',
        'Lý do dừng': r.stop_reason || ''
      })));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, 'ThucTap');
      XLSX.writeFile(workbook, `Danh_sach_thuc_tap_${new Date().toISOString().slice(0, 10)}.xlsx`);
      message.success(`Đã xuất ${rows.length} dòng`);
    } catch (err) {
      message.error(err.message);
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: 'Sinh viên', key: 'student',
      render: (_, r) => (
        <div className="interns__cell">
          {['pending', 'declined'].includes(r.status) ? <strong>{r.candidate_name}</strong> : <Link to={`${base}/${r.id}`}>{r.candidate_name}</Link>}
          <span>{r.candidate_email}</span>
        </div>
      )
    },
    {
      title: 'Nơi thực tập', key: 'job',
      render: (_, r) => <div className="interns__cell interns__cell--job"><strong>{r.job_title}</strong>{isAdmin && <span>{r.company_name}</span>}</div>
    },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (s) => <StatusTag kind="internship" status={s} /> },
    {
      title: 'Tiến độ', key: 'progress',
      render: (_, r) => (
        <div className="interns__cell">
          <span className="interns__progress">{progressText(r)}</span>
          {r.missing_logs > 0 && <span className="interns__missing">Thiếu {r.missing_logs} nhật ký</span>}
        </div>
      )
    },
    { title: 'Báo cáo', key: 'report', render: (_, r) => (r.has_report ? 'Đã nộp' : r.status === 'active' ? 'Chưa nộp' : '–') },
    { title: 'Điểm DN', key: 'company_score', align: 'right', render: (_, r) => formatScore(r.company_score) },
    { title: 'Điểm Khoa', key: 'faculty_score', align: 'right', render: (_, r) => formatScore(r.faculty_score) }
  ];

  const all = Object.values(result.counts).reduce((a, b) => a + b, 0);
  const tabs = [{ key: 'all', label: `Tất cả (${all})` }, ...Object.entries(STATUS.internship).map(([key, s]) => ({ key, label: `${s.text} (${result.counts[key] || 0})` }))];

  return (
    <div className="app-container">
      <PageHeader
        title="Theo dõi thực tập"
        description={isAdmin ? 'Tiến độ, nhật ký, báo cáo và điểm của mọi sinh viên đang thực tập.' : 'Đọc nhật ký, nhận xét và đánh giá thực tập sinh của công ty.'}
        actions={isAdmin && <Button icon={<FileExcelOutlined />} loading={exporting} onClick={exportExcel}>Xuất Excel</Button>}
      />
      {error && <Alert className="interns__alert" type="error" showIcon title="Không tải được danh sách" description={error} action={<Button size="small" onClick={() => setReload((n) => n + 1)}>Thử lại</Button>} />}
      <section className="panel interns__panel">
        <Input.Search className="interns__search" allowClear placeholder={isAdmin ? 'Tên sinh viên, email, công ty, vị trí' : 'Tên sinh viên, email, vị trí'} aria-label="Tìm thực tập sinh" onSearch={(keyword) => change({ keyword })} />
        <Tabs activeKey={filter.status} onChange={(status) => change({ status })} items={tabs} />
        <Table
          columns={columns} dataSource={result.data} rowKey="id" loading={loading} size="middle" scroll={{ x: 'max-content' }}
          pagination={{ current: filter.page, pageSize: PAGE_SIZE, total: result.total, showSizeChanger: false, hideOnSinglePage: true, onChange: (page) => change({ page }) }}
          locale={{ emptyText: <EmptyState title="Không có kỳ thực tập nào" description={filter.keyword || filter.status !== 'all' ? 'Đổi trạng thái hoặc từ khoá để xem thêm.' : 'Khi một hồ sơ trúng tuyển tin thực tập, sinh viên sẽ hiện ở đây.'} /> }}
        />
      </section>
    </div>
  );
}
