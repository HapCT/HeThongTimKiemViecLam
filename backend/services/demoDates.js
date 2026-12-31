// Dời ngày của dữ liệu mẫu (seed) tới hôm nay để tin còn hạn và lịch phỏng vấn nằm ở phía trước,
// không phải seed lại nên giữ được tin đã nhập, ảnh và tài khoản.
const JOB_1_AGE_DAYS = 52; // POSTED_DAYS_AGO[1] trong scripts/seed.js; lệch nhau thì tests/demoDates.test.js báo

// Bảng: [cột ngày tạo dùng để nhận ra dòng mẫu, các cột ngày cần dời, điều kiện thêm]
const TABLES = {
  jobs: ['created_at', ['created_at', 'deadline', 'start_date', 'reviewed_at'], 'source_url IS NULL'],
  applications: ['applied_at', ['applied_at']],
  interviews: ['created_at', ['created_at', 'scheduled_at']],
  internships: ['created_at', ['created_at', 'start_date', 'end_date', 'report_submitted_at', 'company_evaluated_at', 'graded_at']],
  internship_logs: ['created_at', ['created_at']],
  notifications: ['created_at', ['created_at']]
};
const WITH_UPDATED_AT = ['jobs', 'applications', 'interviews', 'internships', 'internship_logs'];

const pad = (n) => String(n).padStart(2, '0');
const shiftViDate = (text, days) => text.replace(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g, (_, d, m, y) => {
  const date = new Date(Number(y), Number(m) - 1, Number(d) + days);
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
});

// Chỉ dời dòng tạo từ ngày seed trở về trước, nên không dòng nào bị đẩy sang tương lai ngoài ý muốn.
// Trả về { days, counts }; days = 0 nghĩa là dữ liệu đang đúng ngày.
async function shiftDemoDates(conn) {
  const [[job]] = await conn.query('SELECT DATEDIFF(CURDATE(), created_at) AS age, DATE_FORMAT(created_at + INTERVAL ? DAY, \'%Y-%m-%d\') AS seeded FROM jobs WHERE id = 1 AND source_url IS NULL', [JOB_1_AGE_DAYS]);
  if (!job) throw new Error('Không thấy tin mẫu số 1, CSDL này chưa seed');
  const days = job.age - JOB_1_AGE_DAYS;
  const counts = {};
  if (days <= 0) return { days: 0, counts };

  const [messages] = await conn.query('SELECT id, body FROM notifications WHERE DATE(created_at) <= ?', [job.seeded]);
  for (const m of messages) {
    const body = shiftViDate(m.body || '', days);
    if (body !== m.body) await conn.query('UPDATE notifications SET body = ? WHERE id = ?', [body, m.id]);
  }
  for (const [table, [key, columns, extra]] of Object.entries(TABLES)) {
    // Giữ nguyên updated_at, nếu không MySQL tự đặt thành bây giờ.
    // MySQL gán lần lượt từ trái sang nhưng WHERE đã chốt dòng từ trước.
    const sets = columns.map((c) => `${c} = ${c} + INTERVAL ${days} DAY`);
    if (WITH_UPDATED_AT.includes(table)) sets.push('updated_at = updated_at');
    const [r] = await conn.query(`UPDATE ${table} SET ${sets.join(', ')} WHERE DATE(${key}) <= ?${extra ? ` AND ${extra}` : ''}`, [job.seeded]);
    counts[table] = r.affectedRows;
  }
  return { days, counts };
}

module.exports = { shiftDemoDates };
