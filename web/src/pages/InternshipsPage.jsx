import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Input, Select, Table, Tabs, message } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import StatusTag from '../components/ui/StatusTag';
import AssignLecturerModal from '../components/AssignLecturerModal';
import { internshipsPath } from '../utils/roles';
import { STATUS, statusText } from '../utils/statusLabels';
import { formatDay, formatScore, progressText } from '../utils/internship';
import './InternshipsPage.css';

const PAGE_SIZE = 10;

const DESCRIPTIONS = {
  company: 'Đọc nhật ký, nhận xét và đánh giá thực tập sinh của công ty.',
  lecturer: 'Đọc nhật ký, nhận xét và chấm báo cáo của sinh viên Khoa phân cho bạn.',
  admin: 'Phân giảng viên, theo dõi tiến độ, nhật ký, báo cáo và điểm của mọi sinh viên.'
};
const canAssign = (r) => ['pending', 'active'].includes(r.status);

// Danh sách thực tập sinh: doanh nghiệp (của công ty mình), giảng viên (được phân), Khoa (tất cả)
export default function InternshipsPage() {
  const { user, isAdmin, isCompany, isLecturer } = useAuth();
  const base = internshipsPath(user.role);
  const [filter, setFilter] = useState({ status: 'all', keyword: '', page: 1 });
  const [lecturers, setLecturers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [result, setResult] = useState({ data: [], counts: {}, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [reload, setReload] = useState(0);

  const change = (next) => {
    setLoading(true);
    setSelected([]); // chỉ phân những dòng đang nhìn thấy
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

  useEffect(() => {
    if (!isAdmin) return;
    api.get('/admin/lecturers').then((res) => setLecturers(res.data)).catch((err) => message.error(err.message));
  }, [isAdmin, reload]);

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
        'Giảng viên hướng dẫn': r.lecturer_name || '',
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
      render: (_, r) => <div className="interns__cell interns__cell--job"><strong>{r.job_title}</strong>{!isCompany && <span>{r.company_name}</span>}</div>
    },
    ...(isLecturer ? [] : [{ title: 'Giảng viên', key: 'lecturer', render: (_, r) => r.lecturer_name || <span className="interns__none">Chưa phân</span> }]),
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
        title={isLecturer ? 'Sinh viên hướng dẫn' : 'Theo dõi thực tập'}
        description={DESCRIPTIONS[user.role]}
        actions={!isCompany && <Button icon={<FileExcelOutlined />} loading={exporting} onClick={exportExcel}>Xuất Excel</Button>}
      />
      {error && <Alert className="interns__alert" type="error" showIcon title="Không tải được danh sách" description={error} action={<Button size="small" onClick={() => setReload((n) => n + 1)}>Thử lại</Button>} />}
      <section className="panel interns__panel">
        <div className="interns__filters">
          <Input.Search className="interns__search" allowClear placeholder={isCompany ? 'Tên sinh viên, email, vị trí' : 'Tên sinh viên, email, công ty, vị trí'} aria-label="Tìm thực tập sinh" onSearch={(keyword) => change({ keyword })} />
          {isAdmin && (
            <Select
              className="interns__lecturer" aria-label="Lọc theo giảng viên" allowClear placeholder="Mọi giảng viên" value={filter.lecturer}
              onChange={(lecturer) => change({ lecturer })}
              options={[{ value: 'none', label: 'Chưa phân giảng viên' }, ...lecturers.map((l) => ({ value: l.id, label: l.full_name }))]}
            />
          )}
          {isAdmin && <Button type="primary" disabled={selected.length === 0} onClick={() => setAssigning(true)}>Phân giảng viên{selected.length > 0 ? ` (${selected.length})` : ''}</Button>}
        </div>
        <Tabs activeKey={filter.status} onChange={(status) => change({ status })} items={tabs} />
        <Table
          columns={columns} dataSource={result.data} rowKey="id" loading={loading} size="middle" scroll={{ x: 'max-content' }}
          rowSelection={isAdmin ? { selectedRowKeys: selected, onChange: setSelected, getCheckboxProps: (r) => ({ disabled: !canAssign(r), 'aria-label': `Chọn ${r.candidate_name}` }) } : undefined}
          pagination={{ current: filter.page, pageSize: PAGE_SIZE, total: result.total, showSizeChanger: false, hideOnSinglePage: true, onChange: (page) => change({ page }) }}
          locale={{ emptyText: <EmptyState title="Không có kỳ thực tập nào" description={filter.keyword || filter.lecturer || filter.status !== 'all' ? 'Đổi bộ lọc để xem thêm.' : isLecturer ? 'Khi Khoa phân sinh viên cho bạn, họ sẽ hiện ở đây.' : 'Khi một hồ sơ trúng tuyển tin thực tập, sinh viên sẽ hiện ở đây.'} /> }}
        />
      </section>
      {assigning && <AssignLecturerModal ids={selected} lecturers={lecturers} onClose={() => setAssigning(false)} onSaved={() => { setAssigning(false); setSelected([]); setReload((n) => n + 1); }} />}
    </div>
  );
}
