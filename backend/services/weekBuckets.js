// Chia dữ liệu theo tuần (thứ Hai → Chủ nhật, giờ máy chủ) cho biểu đồ thống kê.
// Tuần không có dữ liệu vẫn có mặt với giá trị 0 để trục thời gian liền mạch.
const ALLOWED_WEEKS = [4, 8, 12];
const DAY_MS = 24 * 60 * 60 * 1000;

function parseWeeks(value) {
  const n = Number.parseInt(value, 10);
  return ALLOWED_WEEKS.includes(n) ? n : 8;
}

const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // thứ Hai = 0
  return new Date(d.getTime() - offset * DAY_MS);
}

// Danh sách `weeks` tuần gần nhất, tuần hiện tại ở cuối
function buildWeeks(weeks, now = new Date()) {
  const current = mondayOf(now);
  const list = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(current.getFullYear(), current.getMonth(), current.getDate() - i * 7);
    list.push({ start, key: toKey(start) });
  }
  return list;
}

/**
 * Đếm các mốc thời gian vào từng tuần.
 * @param {{start: Date, key: string}[]} weekList từ buildWeeks
 * @param {Record<string, Array<Date|string>>} series tên chuỗi -> danh sách mốc thời gian
 */
function countByWeek(weekList, series) {
  const rows = weekList.map((w) => ({ week_start: w.key, ...Object.fromEntries(Object.keys(series).map((k) => [k, 0])) }));
  const index = new Map(weekList.map((w, i) => [w.key, i]));
  for (const [name, stamps] of Object.entries(series)) {
    for (const stamp of stamps) {
      const i = index.get(toKey(mondayOf(new Date(stamp))));
      if (i !== undefined) rows[i][name] += 1;
    }
  }
  return rows;
}

module.exports = { parseWeeks, buildWeeks, countByWeek, ALLOWED_WEEKS };
