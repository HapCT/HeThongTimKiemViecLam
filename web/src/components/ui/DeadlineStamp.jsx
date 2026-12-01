import { daysUntilDeadline, CLOSING_SOON_DAYS } from '../../utils/jobDeadline';
import './ui.css';

// Ô lịch ghi hạn nộp: điểm nhấn của giao diện.
// Sắp đóng (≤ 7 ngày) tô vàng dạ quang, đã đóng tô đỏ gạch, không có hạn thì để trống.
export default function DeadlineStamp({ deadline, size = 'md' }) {
  const days = daysUntilDeadline(deadline);

  if (days === null) {
    return (
      <div className={`deadline-stamp deadline-stamp--${size} is-open-ended`} title="Không giới hạn hạn nộp">
        <span className="deadline-stamp__day">∞</span>
        <span className="deadline-stamp__note">Không hạn</span>
      </div>
    );
  }

  const d = new Date(deadline);
  let state = 'is-open';
  // Ô nhỏ chỉ đủ chỗ cho "N ngày"
  let note = size === 'sm' ? `${days} ngày` : `Còn ${days} ngày`;
  if (days < 0) {
    state = 'is-closed';
    note = 'Đã đóng';
  } else if (days === 0) {
    state = 'is-soon';
    note = 'Hôm nay';
  } else if (days <= CLOSING_SOON_DAYS) {
    state = 'is-soon';
  }

  const fullDate = d.toLocaleDateString('vi-VN');
  return (
    <div
      className={`deadline-stamp deadline-stamp--${size} ${state}`}
      title={`Hạn nộp ${fullDate}`}
      aria-label={`Hạn nộp ${fullDate}, ${note.toLowerCase()}`}
    >
      <span className="deadline-stamp__month">thg {d.getMonth() + 1}</span>
      <span className="deadline-stamp__day">{d.getDate()}</span>
      <span className="deadline-stamp__note">{note}</span>
    </div>
  );
}
