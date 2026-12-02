// Cảnh báo việc mới và gợi ý việc làm cho sinh viên.
// Điều kiện khớp tin dùng lại buildJobFilters (cùng quy tắc với trang tìm việc và chatbot).
const { pool } = require('../config/db');
const { buildJobFilters } = require('./jobSearch');
const { notify } = require('./notificationService');
const { sendJobAlertEmail } = require('./emailService');

const MAX_ALERTS_PER_CANDIDATE = 5;
const JOB_TYPE_LABELS = { internship: 'Thực tập', full_time: 'Toàn thời gian', part_time: 'Bán thời gian' };
const CRITERIA = ['keyword', 'location', 'job_type', 'category_id', 'min_salary', 'max_salary'];

const millions = (v) => `${(Number(v) / 1000000).toLocaleString('vi-VN')} triệu`;

// Tên ngắn của cảnh báo để hiện trên giao diện / thông báo, ví dụ "React, Hà Nội, Thực tập"
function describeAlert(alert) {
  const parts = [];
  if (alert.keyword) parts.push(alert.keyword);
  if (alert.category_name) parts.push(alert.category_name);
  if (alert.location) parts.push(alert.location);
  if (alert.job_type) parts.push(JOB_TYPE_LABELS[alert.job_type] || alert.job_type);
  if (alert.min_salary && alert.max_salary) parts.push(`${millions(alert.min_salary)}–${millions(alert.max_salary)}`);
  else if (alert.min_salary) parts.push(`từ ${millions(alert.min_salary)}`);
  else if (alert.max_salary) parts.push(`dưới ${millions(alert.max_salary)}`);
  return parts.join(', ') || 'Mọi tin mới';
}

const hasCriteria = (alert) => CRITERIA.some((k) => alert[k] !== null && alert[k] !== undefined && alert[k] !== '');

// Id các tin (đã duyệt, còn hạn) khớp điều kiện cảnh báo; truyền jobId để chỉ kiểm một tin
async function matchingJobIds(alert, jobId = null) {
  const { whereSql, params } = buildJobFilters({
    status: 'approved',
    keyword: alert.keyword,
    location: alert.location,
    job_type: alert.job_type,
    category_id: alert.category_id,
    min_salary: alert.min_salary,
    max_salary: alert.max_salary
  });
  const [rows] = await pool.query(
    `SELECT j.id FROM jobs j LEFT JOIN companies comp ON j.company_id = comp.id ${whereSql}${jobId ? ' AND j.id = ?' : ''}`,
    jobId ? [...params, jobId] : params
  );
  return new Set(rows.map((r) => r.id));
}

const alertMatchesJob = async (alert, jobId) => (await matchingJobIds(alert, jobId)).has(Number(jobId));

/**
 * Gọi sau khi một tin chuyển sang 'approved' (mọi đường duyệt). Báo cho sinh viên có cảnh báo khớp.
 * Mỗi sinh viên chỉ được báo một lần cho mỗi tin (khoá chính job_alert_hits).
 * @returns {Promise<{ notified: number }>}
 */
async function onJobApproved(jobId) {
  const [[job]] = await pool.query(
    `SELECT j.id, j.title, j.location, j.status, j.company_id, comp.name AS company_name
     FROM jobs j JOIN companies comp ON comp.id = j.company_id
     WHERE j.id = ? AND j.status = 'approved' AND j.is_deleted = 0`,
    [jobId]
  );
  if (!job) return { notified: 0 };

  const [alerts] = await pool.query(
    `SELECT al.*, cat.name AS category_name, c.user_id, c.full_name, u.email
     FROM job_alerts al
     JOIN candidates c ON c.id = al.candidate_id
     JOIN users u ON u.id = c.user_id
     LEFT JOIN categories cat ON cat.id = al.category_id
     WHERE al.is_active = 1 AND u.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM job_alert_hits h WHERE h.candidate_id = al.candidate_id AND h.job_id = ?)
     ORDER BY al.id`,
    [jobId]
  );

  let notified = 0;
  for (const alert of alerts) {
    if (!(await alertMatchesJob(alert, jobId))) continue;
    // INSERT IGNORE: cảnh báo thứ hai của cùng sinh viên (hoặc lần duyệt lại) sẽ không chèn được → không báo trùng
    const [hit] = await pool.query(
      'INSERT IGNORE INTO job_alert_hits (candidate_id, job_id, alert_id) VALUES (?, ?, ?)',
      [alert.candidate_id, jobId, alert.id]
    );
    if (hit.affectedRows === 0) continue;

    const label = describeAlert(alert);
    await notify({
      userId: alert.user_id,
      title: `Tin mới khớp cảnh báo "${label}"`,
      body: `${job.company_name} vừa đăng "${job.title}"${job.location ? ` tại ${job.location}` : ''}.`,
      type: 'job',
      refId: jobId
    });
    sendJobAlertEmail({
      toEmail: alert.email,
      candidateName: alert.full_name,
      jobId,
      jobTitle: job.title,
      companyName: job.company_name,
      location: job.location,
      alertLabel: label
    }).catch((err) => console.error('job alert email error:', err.message));
    notified += 1;
  }

  // Sinh viên quan tâm công ty: báo tin mới, bỏ qua ai đã nhận thông báo về tin này (từ cảnh báo, hay lần duyệt trước)
  const [followers] = await pool.query(
    `SELECT c.user_id
     FROM company_follows f
     JOIN candidates c ON c.id = f.candidate_id
     JOIN users u ON u.id = c.user_id
     WHERE f.company_id = ? AND u.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = c.user_id AND n.type = 'job' AND n.ref_id = ?)`,
    [job.company_id, jobId]
  );
  for (const follower of followers) {
    await notify({
      userId: follower.user_id,
      title: `${job.company_name} có tin tuyển dụng mới`,
      body: `"${job.title}"${job.location ? ` tại ${job.location}` : ''}.`,
      type: 'job',
      refId: jobId
    });
  }
  return { notified, followers: followers.length };
}

// Gọi onJobApproved mà không để lỗi gửi thông báo làm hỏng thao tác duyệt tin
async function safeOnJobApproved(jobId) {
  try {
    return await onJobApproved(jobId);
  } catch (err) {
    console.error(`onJobApproved(${jobId}) error:`, err);
    return { notified: 0 };
  }
}

// ---------- Gợi ý việc làm ----------
// Ngành học (tự do) -> nhóm ngành nghề của tin. So bằng biểu thức để "Kỹ thuật phần mềm" không bị xếp nhầm
// vào "Kỹ thuật - Cơ điện tử" như khi so từng từ.
const MAJOR_TO_CATEGORY = [
  { test: /công nghệ thông tin|phần mềm|an toàn thông tin|mạng máy tính|khoa học máy tính|hệ thống thông tin|dữ liệu|\bit\b/i, category: /công nghệ thông tin/i },
  { test: /kinh tế|tài chính|kế toán|ngân hàng|quản trị kinh doanh/i, category: /kinh tế|tài chính/i },
  { test: /thiết kế|đồ họa|đồ hoạ|ui|ux|mỹ thuật/i, category: /thiết kế|ui\/ux/i },
  { test: /marketing|truyền thông|quảng cáo/i, category: /marketing|truyền thông/i },
  { test: /sư phạm|giáo dục/i, category: /giáo dục/i },
  { test: /cơ khí|điện tử|cơ điện|tự động hóa|tự động hoá|kỹ thuật điện|ô tô/i, category: /kỹ thuật|cơ điện/i }
];

const PROVINCES = ['Hà Nội', 'Hưng Yên', 'TP. Hồ Chí Minh', 'Hồ Chí Minh', 'Đà Nẵng', 'Hải Phòng', 'Bắc Ninh', 'Hải Dương'];

/**
 * Tin đang mở phù hợp với sinh viên, kèm lý do. Không gọi AI: chấm theo
 * cảnh báo đã lưu (+3), ngành học khớp nhóm ngành (+2), cùng tỉnh với địa chỉ (+1); bằng điểm thì tin mới hơn trước.
 * Bỏ các tin đã nộp.
 */
async function scoreOpenJobsForCandidate(candidateId) {
  const [[candidate]] = await pool.query('SELECT major, address FROM candidates WHERE id = ?', [candidateId]);
  const { whereSql, params } = buildJobFilters({ status: 'approved' });
  const [jobs] = await pool.query(
    `SELECT j.*, comp.name AS company_name, comp.logo_url AS company_logo, cat.name AS category_name,
            (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count,
            (SELECT COUNT(*) FROM saved_jobs sj WHERE sj.job_id = j.id AND sj.candidate_id = ?) AS is_saved
     FROM jobs j
     LEFT JOIN companies comp ON j.company_id = comp.id
     LEFT JOIN categories cat ON j.category_id = cat.id
     ${whereSql}
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id AND a.candidate_id = ?)
     ORDER BY j.created_at DESC
     LIMIT 100`,
    [candidateId, ...params, candidateId]
  );
  if (jobs.length === 0) return [];

  const [alerts] = await pool.query(
    `SELECT al.*, cat.name AS category_name FROM job_alerts al
     LEFT JOIN categories cat ON cat.id = al.category_id
     WHERE al.candidate_id = ? AND al.is_active = 1`,
    [candidateId]
  );
  const alertHits = new Map(); // job_id -> nhãn cảnh báo khớp đầu tiên (mỗi cảnh báo một truy vấn)
  for (const alert of alerts) {
    const ids = await matchingJobIds(alert);
    ids.forEach((id) => { if (!alertHits.has(id)) alertHits.set(id, describeAlert(alert)); });
  }

  const majorRule = candidate?.major ? MAJOR_TO_CATEGORY.find((r) => r.test.test(candidate.major)) : null;
  const province = candidate?.address ? PROVINCES.find((p) => candidate.address.includes(p)) : null;

  return jobs
    .map((job) => {
      const reasons = [];
      let score = 0;
      if (alertHits.has(job.id)) {
        score += 3;
        reasons.push(`Khớp cảnh báo "${alertHits.get(job.id)}"`);
      }
      if (majorRule && job.category_name && majorRule.category.test(job.category_name)) {
        score += 2;
        reasons.push(`Hợp ngành ${candidate.major}`);
      }
      if (province && job.location && job.location.includes(province.replace('TP. ', ''))) {
        score += 1;
        reasons.push(`Gần bạn (${province})`);
      }
      return { ...job, recommend_score: score, recommend_reasons: reasons };
    });
}

// Chỉ giữ tin có ít nhất một lý do
async function getRecommendations(candidateId, limit = 6) {
  const jobs = await scoreOpenJobsForCandidate(candidateId);
  return jobs
    .filter((job) => job.recommend_score > 0)
    .sort((a, b) => b.recommend_score - a.recommend_score || new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit);
}

module.exports = {
  MAX_ALERTS_PER_CANDIDATE,
  CRITERIA,
  describeAlert,
  hasCriteria,
  alertMatchesJob,
  onJobApproved,
  safeOnJobApproved,
  getRecommendations,
  scoreOpenJobsForCandidate
};
