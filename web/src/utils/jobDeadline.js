// Hạn nộp hồ sơ đã qua hay chưa (so theo ngày, bỏ qua giờ)
export function isDeadlinePassed(deadline) {
  if (!deadline) return false;
  const today = new Date(new Date().toDateString());
  return new Date(deadline) < today;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Số ngày còn lại tới hạn nộp (0 = hôm nay, âm = đã qua); null nếu không có hạn
export function daysUntilDeadline(deadline) {
  if (!deadline) return null;
  const d = new Date(deadline);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = new Date(new Date().toDateString());
  return Math.round((target - today) / DAY_MS);
}

// Hạn nộp được coi là "sắp đóng" khi còn từ 0 đến 7 ngày
export const CLOSING_SOON_DAYS = 7;
