import dayjs from 'dayjs';

export const formatDay = (iso) => (iso ? dayjs(iso).format('DD/MM/YYYY') : '–');
export const formatScore = (score) => (score === null || score === undefined ? '–' : Number(score).toLocaleString('vi-VN'));

// Khoảng ngày của một tuần trong kỳ; tuần cuối dừng ở ngày kết thúc
export function weekRange(item, week) {
  const from = dayjs(item.start_date).add((week - 1) * 7, 'day');
  const to = from.add(6, 'day');
  const end = dayjs(item.end_date);
  return `${from.format('DD/MM')} – ${(to.isAfter(end) ? end : to).format('DD/MM')}`;
}

export function progressText(item) {
  if (item.status !== 'active') return '–';
  return item.current_week === 0 ? `Bắt đầu ${formatDay(item.start_date)}` : `Tuần ${item.current_week}/${item.total_weeks}`;
}
