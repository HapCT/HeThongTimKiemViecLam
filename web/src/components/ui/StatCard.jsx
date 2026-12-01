import { Skeleton } from 'antd';
import './ui.css';

// Ô số liệu: con số lớn, nhãn bên dưới, ghi chú tuỳ chọn
export default function StatCard({ label, value, hint, loading, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`stat-card${onClick ? ' is-clickable' : ''}`} onClick={onClick}>
      {loading ? (
        <Skeleton active paragraph={false} title={{ width: '60%' }} />
      ) : (
        <span className="stat-card__value display">{value ?? '–'}</span>
      )}
      <span className="stat-card__label">{label}</span>
      {hint && <span className="stat-card__hint">{hint}</span>}
    </Tag>
  );
}
