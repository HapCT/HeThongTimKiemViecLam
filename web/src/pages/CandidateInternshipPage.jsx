import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, DatePicker, InputNumber, Modal, Popconfirm, Skeleton, message } from 'antd';
import dayjs from 'dayjs';
import api from '../api/client';
import { useRealtime } from '../context/RealtimeContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import CompanyMark from '../components/ui/CompanyMark';
import StatusTag from '../components/ui/StatusTag';
import InternshipView from '../components/InternshipView';
import { formatDay } from '../utils/internship';
import './CandidateInternshipPage.css';

// Ngày gợi ý theo tin; tin không ghi hoặc ngày đó đã qua thì lấy hôm nay
function suggestedStart(offer) {
  const today = dayjs().startOf('day');
  const fromJob = offer.job_start_date ? dayjs(offer.job_start_date) : today;
  return fromJob.isBefore(today) ? today : fromJob;
}

function ConfirmModal({ offer, onClose, onDone }) {
  const [start, setStart] = useState(() => suggestedStart(offer));
  const [months, setMonths] = useState(offer.duration_months || 3);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      const body = { start_date: start.format('YYYY-MM-DD') };
      if (!offer.duration_months) body.duration_months = months;
      const res = await api.post(`/internships/${offer.id}/confirm`, body);
      message.success(res.message);
      onDone();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title="Nhận nơi thực tập" okText="Nhận thực tập ở đây" cancelText="Để sau" onCancel={onClose} onOk={submit}
      okButtonProps={{ loading: saving, disabled: !start || !months }}>
      <p className="cintern__modal-intro">{offer.job_title}, {offer.company_name}</p>
      <div className="cintern__fields">
        <label>
          <span>Ngày bắt đầu</span>
          <DatePicker value={start} onChange={setStart} format="DD/MM/YYYY" allowClear={false}
            disabledDate={(d) => d.isBefore(dayjs(offer.applied_date), 'day') || d.isAfter(dayjs().add(1, 'year'), 'day')} />
        </label>
        <label>
          <span>Số tháng</span>
          {offer.duration_months ? <strong>{offer.duration_months} tháng (theo tin)</strong> : <InputNumber min={1} max={12} precision={0} value={months} onChange={setMonths} />}
        </label>
      </div>
      {start && months && (
        <p className="cintern__modal-end">Kết thúc ngày {start.add(months, 'month').subtract(1, 'day').format('DD/MM/YYYY')}. Khi đang thực tập ở đây, bạn chưa nhận được nơi khác.</p>
      )}
    </Modal>
  );
}

export default function CandidateInternshipPage() {
  const { notificationTick } = useRealtime();
  const [items, setItems] = useState(null);
  const [current, setCurrent] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/internships?limit=100');
      // Mặc định mở kỳ đang diễn ra, không có thì kỳ gần nhất đã xong hoặc đã dừng
      const opened = data.filter((i) => ['active', 'completed', 'stopped'].includes(i.status));
      const pick = opened.find((i) => i.id === selectedId) || opened[0];
      const detail = pick ? (await api.get(`/internships/${pick.id}`)).data : null;
      setItems(data);
      setCurrent(detail);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [selectedId]);

  // Tải lại khi có thông báo mới (được nhận xét, được chấm...) mà không mất chữ đang viết
  useEffect(() => { load(); }, [load, notificationTick]);

  const decline = async (offer) => {
    try {
      const res = await api.post(`/internships/${offer.id}/decline`);
      message.success(res.message);
      load();
    } catch (err) {
      message.error(err.message);
    }
  };

  const offers = (items || []).filter((i) => i.status === 'pending');
  const others = (items || []).filter((i) => i.status !== 'pending' && i.id !== current?.id);
  const hasActive = (items || []).some((i) => i.status === 'active');

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader title="Thực tập" description="Nhận nơi thực tập, viết nhật ký mỗi tuần, nộp báo cáo và xem kết quả." />
        {error && <Alert type="error" showIcon title="Không tải được thông tin thực tập" description={error} action={<Button size="small" onClick={load}>Thử lại</Button>} />}
        {!items && !error && <Skeleton active paragraph={{ rows: 8 }} title={false} />}

        {items && items.length === 0 && (
          <EmptyState
            title="Bạn chưa có kỳ thực tập nào"
            description="Khi trúng tuyển một tin thực tập, lời mời nhận việc sẽ hiện ở đây."
            action={<Link to="/jobs?job_type=internship"><Button type="primary">Tìm tin thực tập</Button></Link>}
          />
        )}

        {offers.length > 0 && (
          <section className="panel cintern__block">
            <h2 className="panel__title">Chờ bạn xác nhận</h2>
            {hasActive && <p className="cintern__hint">Bạn đang thực tập nên chưa nhận thêm nơi khác được. Nơi nào không đi thì bấm từ chối để doanh nghiệp biết.</p>}
            <ul className="cintern__list">
              {offers.map((offer) => (
                <li key={offer.id} className="cintern__row">
                  <CompanyMark name={offer.company_name} logoUrl={offer.company_logo} size={40} />
                  <div className="cintern__text">
                    <strong>{offer.job_title}</strong>
                    <span>{offer.company_name}{offer.duration_months ? ` · ${offer.duration_months} tháng` : ''}{offer.job_start_date ? ` · dự kiến từ ${formatDay(offer.job_start_date)}` : ''}</span>
                  </div>
                  <div className="cintern__buttons">
                    {!hasActive && <Button type="primary" onClick={() => setConfirming(offer)}>Nhận thực tập</Button>}
                    <Popconfirm title="Từ chối nơi thực tập này?" description="Từ chối rồi sẽ không nhận lại được." okText="Từ chối" cancelText="Để sau" okButtonProps={{ danger: true }} onConfirm={() => decline(offer)}>
                      <Button danger>Từ chối</Button>
                    </Popconfirm>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {current && <InternshipView key={current.id} item={current} role="candidate" onChanged={load} />}

        {others.length > 0 && (
          <section className="panel cintern__block cintern__others">
            <h2 className="panel__title">Các nơi khác</h2>
            <ul className="cintern__list">
              {others.map((it) => (
                <li key={it.id} className="cintern__row">
                  <div className="cintern__text"><strong>{it.job_title}</strong><span>{it.company_name}</span></div>
                  <StatusTag kind="internship" status={it.status} />
                  {it.status !== 'declined' && <Button size="small" onClick={() => setSelectedId(it.id)}>Xem</Button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {confirming && <ConfirmModal offer={confirming} onClose={() => setConfirming(null)} onDone={() => { setConfirming(null); load(); }} />}
    </div>
  );
}
