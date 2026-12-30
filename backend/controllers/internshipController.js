const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { notify } = require('../services/notificationService');

const REPORT_DIR = path.join(__dirname, '..', 'uploads', 'reports');
const STATUSES = ['pending', 'active', 'completed', 'declined', 'stopped'];

// Tuần 1 bắt đầu từ start_date. Tuần cuối có thể không đủ 7 ngày.
// current_week: tuần đang diễn ra (0: chưa bắt đầu); ended_weeks: số tuần đã qua hẳn
const TOTAL_WEEKS = 'CEIL((DATEDIFF(i.end_date, i.start_date) + 1) / 7)';
const CURRENT_WEEK = `LEAST(${TOTAL_WEEKS}, GREATEST(0, FLOOR(DATEDIFF(CURDATE(), i.start_date) / 7) + 1))`;
const ENDED_WEEKS = `IF(CURDATE() > i.end_date, ${TOTAL_WEEKS}, GREATEST(0, FLOOR(DATEDIFF(CURDATE(), i.start_date) / 7)))`;

const SELECT_INTERNSHIP = `
  SELECT i.id, i.application_id, i.status, i.stop_reason, i.report_url, i.report_name, i.report_submitted_at,
         i.company_score, i.company_comment, i.company_evaluated_at, i.faculty_score, i.faculty_comment, i.graded_at, i.created_at,
         DATE_FORMAT(i.start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(i.end_date, '%Y-%m-%d') AS end_date,
         ${TOTAL_WEEKS} AS total_weeks, ${CURRENT_WEEK} AS current_week,
         (SELECT COUNT(*) FROM internship_logs l WHERE l.internship_id = i.id) AS log_count,
         IF(i.status = 'active', ${ENDED_WEEKS} - (SELECT COUNT(*) FROM internship_logs l WHERE l.internship_id = i.id AND l.week_no <= ${ENDED_WEEKS}), 0) AS missing_logs,
         a.candidate_id, DATE_FORMAT(a.applied_at, '%Y-%m-%d') AS applied_date,
         c.user_id AS candidate_user_id, c.full_name AS candidate_name, c.university, c.major, c.phone AS candidate_phone, u.email AS candidate_email,
         j.id AS job_id, j.title AS job_title, j.location AS job_location, j.duration_months, DATE_FORMAT(j.start_date, '%Y-%m-%d') AS job_start_date,
         j.company_id, comp.user_id AS company_user_id, comp.name AS company_name, comp.logo_url AS company_logo,
         i.lecturer_id, lect.full_name AS lecturer_name, lu.email AS lecturer_email, lect.phone AS lecturer_phone,
         IF(lu.status = 'active', lu.id, NULL) AS lecturer_user_id,
         (SELECT g.full_name FROM lecturers g WHERE g.user_id = i.graded_by) AS graded_by_lecturer`;
const FROM_INTERNSHIP = `
  FROM internships i
  JOIN applications a ON a.id = i.application_id
  JOIN candidates c ON c.id = a.candidate_id
  JOIN users u ON u.id = c.user_id
  JOIN jobs j ON j.id = a.job_id
  JOIN companies comp ON comp.id = j.company_id
  LEFT JOIN lecturers lect ON lect.id = i.lecturer_id
  LEFT JOIN users lu ON lu.id = lect.user_id`;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const handle = (label, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ success: false, message: error.message });
    console.error(`${label} error:`, error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// Điều kiện chỉ lấy kỳ thực tập người dùng được xem: của mình, của công ty mình, được phân hướng dẫn, hoặc tất cả (Khoa)
function scopeOf(user) {
  if (user.role === 'admin') return { sql: '1 = 1', params: [] };
  if (user.role === 'company') return { sql: 'j.company_id = ?', params: [user.company_id || 0] };
  if (user.role === 'lecturer') return { sql: 'i.lecturer_id = ?', params: [user.lecturer_id || 0] };
  return { sql: 'a.candidate_id = ?', params: [user.candidate_id || 0] };
}

// Người không liên quan nhận 404, không phân biệt với kỳ không tồn tại
async function findVisible(id, user, db = pool) {
  const scope = scopeOf(user);
  const [rows] = await db.query(`${SELECT_INTERNSHIP} ${FROM_INTERNSHIP} WHERE i.id = ? AND ${scope.sql}`, [Number(id) || 0, ...scope.params]);
  if (rows.length === 0) throw new HttpError(404, 'Không tìm thấy kỳ thực tập');
  return rows[0];
}

// Bỏ trường nội bộ; sinh viên chỉ thấy điểm khi Khoa đã kết thúc kỳ thực tập
function present(row, user) {
  const { candidate_user_id, company_user_id, lecturer_user_id, report_url, company_score, company_comment, faculty_score, faculty_comment, ...rest } = row;
  const showScores = user.role !== 'candidate' || row.status === 'completed';
  const toNumber = (v) => (v === null ? null : Number(v));
  return {
    ...rest,
    total_weeks: toNumber(row.total_weeks),
    current_week: toNumber(row.current_week),
    missing_logs: Number(row.missing_logs),
    has_report: Boolean(report_url),
    company_score: showScores ? toNumber(company_score) : null,
    company_comment: showScores ? company_comment : null,
    faculty_score: showScores ? toNumber(faculty_score) : null,
    faculty_comment: showScores ? faculty_comment : null
  };
}

/**
 * Chạy một thay đổi trong giao dịch, khoá theo sinh viên: hai yêu cầu cùng lúc
 * (xác nhận hai nơi, sửa nhật ký trong lúc đang được nhận xét...) sẽ xếp hàng.
 * fn trả về danh sách thông báo; chỉ gửi sau khi lưu xong.
 */
async function change(req, fn) {
  const { candidate_id: candidateId } = await findVisible(req.params.id, req.user);
  const conn = await pool.getConnection();
  let notices;
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM candidates WHERE id = ? FOR UPDATE', [candidateId]);
    notices = await fn(await findVisible(req.params.id, req.user, conn), conn);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  for (const notice of notices || []) {
    // Dữ liệu đã lưu; thông báo lỗi thì không báo thao tác thất bại
    await notify({ senderId: req.user.id, type: 'internship', refId: req.params.id, ...notice })
      .catch((err) => console.error('internship notify error:', err));
  }
}

// Báo giảng viên hướng dẫn; chưa phân (hoặc tài khoản giảng viên bị khoá) thì báo Khoa
async function facultyNotices(conn, row, title, body) {
  if (row.lecturer_user_id) return [{ userId: row.lecturer_user_id, title, body }];
  const [admins] = await conn.query("SELECT id FROM users WHERE role = 'admin' AND status = 'active'");
  return admins.map((a) => ({ userId: a.id, title, body }));
}

function requireStatus(row, status, message) {
  if (row.status !== status) throw new HttpError(409, message);
}

function requireStarted(row) {
  requireStatus(row, 'active', 'Kỳ thực tập không ở trạng thái đang diễn ra');
  if (Number(row.current_week) < 1) throw new HttpError(409, 'Kỳ thực tập chưa bắt đầu');
}

const viDate = (iso) => iso.split('-').reverse().join('/');

// Mở kỳ thực tập cho đơn vừa trúng tuyển (gọi trong giao dịch của applicationController)
exports.createForApplication = async (conn, applicationId) => {
  const [result] = await conn.query('INSERT INTO internships (application_id) VALUES (?)', [applicationId]);
  return result.insertId;
};

// GET /api/internships?status=&keyword=&page=&limit=
exports.list = handle('listInternships', async (req, res) => {
  const page = Math.min(100000, Math.max(1, parseInt(req.query.page, 10) || 1));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const { status } = req.query;
  const keyword = String(req.query.keyword || '').trim();
  const scope = scopeOf(req.user);
  let where = scope.sql;
  const params = [...scope.params];
  // ?lecturer=none: chưa phân giảng viên; ?lecturer=<id>: của một giảng viên
  if (req.query.lecturer === 'none') {
    where += ' AND i.lecturer_id IS NULL';
  } else if (Number(req.query.lecturer) > 0) {
    where += ' AND i.lecturer_id = ?';
    params.push(Number(req.query.lecturer));
  }
  if (keyword) {
    const like = `%${keyword.replace(/[\\%_]/g, '\\$&')}%`;
    where += ' AND (c.full_name LIKE ? OR u.email LIKE ? OR comp.name LIKE ? OR j.title LIKE ?)';
    params.push(like, like, like, like);
  }

  // Số lượng theo trạng thái không phụ thuộc trạng thái đang lọc, để hiện trên các tab
  const [countRows] = await pool.query(`SELECT i.status, COUNT(*) AS n ${FROM_INTERNSHIP} WHERE ${where} GROUP BY i.status`, params);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const row of countRows) counts[row.status] = row.n;

  const filtered = STATUSES.includes(status);
  const total = filtered ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0);
  const [rows] = await pool.query(
    `${SELECT_INTERNSHIP} ${FROM_INTERNSHIP} WHERE ${where}${filtered ? ' AND i.status = ?' : ''}
     ORDER BY FIELD(i.status, 'active', 'pending', 'completed', 'stopped', 'declined'), i.id DESC LIMIT ? OFFSET ?`,
    [...params, ...(filtered ? [status] : []), limit, (page - 1) * limit]
  );
  res.json({ success: true, data: rows.map((r) => present(r, req.user)), counts, pagination: { total, page, limit } });
});

// GET /api/internships/:id
exports.detail = handle('getInternship', async (req, res) => {
  const row = await findVisible(req.params.id, req.user);
  const [logs] = await pool.query(
    'SELECT week_no, content, company_feedback, faculty_feedback, updated_at FROM internship_logs WHERE internship_id = ? ORDER BY week_no',
    [row.id]
  );
  res.json({ success: true, data: { ...present(row, req.user), logs } });
});

// POST /api/internships/:id/confirm (sinh viên) — { start_date, duration_months? }
exports.confirm = handle('confirmInternship', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStatus(row, 'pending', 'Lời mời thực tập này đã được trả lời');
    const [[{ active }]] = await conn.query(
      "SELECT COUNT(*) AS active FROM internships i JOIN applications a ON a.id = i.application_id WHERE a.candidate_id = ? AND i.status = 'active'",
      [row.candidate_id]
    );
    if (active > 0) throw new HttpError(409, 'Bạn đang có một kỳ thực tập khác, chưa thể xác nhận thêm');

    const { start_date: startDate } = req.body;
    const months = row.duration_months || req.body.duration_months;
    if (!months) throw new HttpError(400, 'Tin tuyển dụng không ghi thời lượng, vui lòng nhập số tháng thực tập');
    const [[range]] = await conn.query('SELECT ? >= ? AND ? <= DATE_ADD(CURDATE(), INTERVAL 1 YEAR) AS ok', [startDate, row.applied_date, startDate]);
    if (!range.ok) throw new HttpError(400, 'Ngày bắt đầu phải từ ngày nộp hồ sơ và không quá một năm tới');

    await conn.query(
      "UPDATE internships SET status = 'active', start_date = ?, end_date = DATE_SUB(DATE_ADD(?, INTERVAL ? MONTH), INTERVAL 1 DAY) WHERE id = ?",
      [startDate, startDate, months, row.id]
    );
    return [{
      userId: row.company_user_id, title: 'Sinh viên xác nhận thực tập',
      body: `${row.candidate_name} đã nhận vị trí "${row.job_title}", bắt đầu ngày ${viDate(startDate)}.`
    }];
  });
  res.json({ success: true, message: 'Đã xác nhận nơi thực tập' });
});

// POST /api/internships/:id/decline (sinh viên)
exports.decline = handle('declineInternship', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStatus(row, 'pending', 'Lời mời thực tập này đã được trả lời');
    await conn.query("UPDATE internships SET status = 'declined' WHERE id = ?", [row.id]);
    return [{ userId: row.company_user_id, title: 'Sinh viên từ chối thực tập', body: `${row.candidate_name} không nhận vị trí "${row.job_title}".` }];
  });
  res.json({ success: true, message: 'Đã từ chối nơi thực tập này' });
});

function weekOf(req, row) {
  const week = Number(req.params.week);
  if (!Number.isInteger(week) || week < 1 || week > Number(row.total_weeks)) throw new HttpError(400, 'Tuần không nằm trong kỳ thực tập');
  return week;
}

// PUT /api/internships/:id/logs/:week (sinh viên) — { content }
exports.saveLog = handle('saveInternshipLog', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStarted(row);
    const week = weekOf(req, row);
    if (week > Number(row.current_week)) throw new HttpError(409, 'Tuần này chưa bắt đầu');
    const [[log]] = await conn.query('SELECT id, company_feedback, faculty_feedback FROM internship_logs WHERE internship_id = ? AND week_no = ?', [row.id, week]);
    if (log && (log.company_feedback || log.faculty_feedback)) throw new HttpError(409, 'Nhật ký tuần này đã được nhận xét nên không sửa được nữa');
    if (log) {
      await conn.query('UPDATE internship_logs SET content = ? WHERE id = ?', [req.body.content, log.id]);
      return [];
    }
    await conn.query('INSERT INTO internship_logs (internship_id, week_no, content) VALUES (?, ?, ?)', [row.id, week, req.body.content]);
    const notice = { title: `Nhật ký thực tập tuần ${week}`, body: `${row.candidate_name} vừa gửi nhật ký tuần ${week} (${row.job_title}).` };
    // Nhật ký tuần chỉ báo người trực tiếp theo dõi, không báo mọi admin
    return [row.company_user_id, row.lecturer_user_id].filter(Boolean).map((userId) => ({ userId, ...notice }));
  });
  res.json({ success: true, message: 'Đã lưu nhật ký' });
});

// PATCH /api/internships/:id/logs/:week/feedback (doanh nghiệp, giảng viên hướng dẫn, Khoa) — { feedback }
exports.feedbackLog = handle('feedbackInternshipLog', async (req, res) => {
  const isCompany = req.user.role === 'company';
  const who = { company: req.user.company_name, lecturer: `Giảng viên ${req.user.lecturer_name}` }[req.user.role] || 'Khoa';
  await change(req, async (row, conn) => {
    requireStarted(row);
    const week = weekOf(req, row);
    const column = isCompany ? 'company_feedback' : 'faculty_feedback';
    const [result] = await conn.query(`UPDATE internship_logs SET ${column} = ?, updated_at = updated_at WHERE internship_id = ? AND week_no = ?`, [req.body.feedback, row.id, week]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Sinh viên chưa viết nhật ký tuần này');
    return [{ userId: row.candidate_user_id, title: `Nhận xét nhật ký tuần ${week}`, body: `${who}: ${req.body.feedback}` }];
  });
  res.json({ success: true, message: 'Đã gửi nhận xét' });
});

const removeReport = (fileName) => fs.promises.unlink(path.join(REPORT_DIR, path.basename(fileName))).catch(() => {});

// POST /api/internships/:id/report (sinh viên) — tệp "file"; nộp lại thì thay bản cũ
exports.submitReport = handle('submitInternshipReport', async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Vui lòng chọn tệp báo cáo');
  // multer đọc tên tệp theo latin1; đổi lại UTF-8 để giữ dấu tiếng Việt
  const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  const ext = path.extname(originalName);
  const reportName = `${path.basename(originalName, ext).slice(0, 200)}${ext}`;
  let oldUrl;
  try {
    await change(req, async (row, conn) => {
      requireStarted(row);
      oldUrl = row.report_url;
      await conn.query('UPDATE internships SET report_url = ?, report_name = ?, report_submitted_at = NOW() WHERE id = ?', [req.file.filename, reportName, row.id]);
      const title = 'Báo cáo thực tập mới';
      const body = `${row.candidate_name} đã nộp báo cáo thực tập (${row.job_title}).`;
      return [{ userId: row.company_user_id, title, body }, ...await facultyNotices(conn, row, title, body)];
    });
  } catch (error) {
    await removeReport(req.file.filename);
    throw error;
  }
  if (oldUrl) await removeReport(oldUrl);
  res.json({ success: true, message: 'Đã nộp báo cáo' });
});

// GET /api/internships/:id/report
exports.downloadReport = handle('downloadInternshipReport', async (req, res) => {
  const row = await findVisible(req.params.id, req.user);
  const filePath = row.report_url && path.join(REPORT_DIR, path.basename(row.report_url));
  if (!filePath || !fs.existsSync(filePath)) throw new HttpError(404, 'Chưa có tệp báo cáo');
  res.download(filePath, row.report_name);
});

// PUT /api/internships/:id/company-evaluation (doanh nghiệp) — { score, comment }
exports.evaluate = handle('evaluateInternship', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStarted(row);
    await conn.query('UPDATE internships SET company_score = ?, company_comment = ?, company_evaluated_at = NOW() WHERE id = ?', [req.body.score, req.body.comment, row.id]);
    // Sửa lại đánh giá thì không báo thêm lần nữa
    if (row.company_evaluated_at) return [];
    return facultyNotices(conn, row, 'Đánh giá thực tập từ doanh nghiệp', `${row.company_name} đã đánh giá ${row.candidate_name}.`);
  });
  res.json({ success: true, message: 'Đã lưu đánh giá' });
});

// POST /api/internships/:id/grade (giảng viên hướng dẫn, Khoa) — { score, comment? }; chấm xong là kết thúc kỳ
exports.grade = handle('gradeInternship', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStarted(row);
    if (!row.report_url) throw new HttpError(409, 'Sinh viên chưa nộp báo cáo');
    if (!row.company_evaluated_at) throw new HttpError(409, 'Doanh nghiệp chưa đánh giá');
    await conn.query(
      "UPDATE internships SET status = 'completed', faculty_score = ?, faculty_comment = ?, graded_at = NOW(), graded_by = ? WHERE id = ?",
      [req.body.score, req.body.comment || null, req.user.id, row.id]
    );
    const body = `Kỳ thực tập "${row.job_title}" tại ${row.company_name} đã được Khoa chấm và kết thúc.`;
    return [
      { userId: row.candidate_user_id, title: 'Đã có kết quả thực tập', body },
      { userId: row.company_user_id, title: `Kết thúc thực tập: ${row.candidate_name}`, body }
    ];
  });
  res.json({ success: true, message: 'Đã chấm điểm và kết thúc kỳ thực tập' });
});

// POST /api/internships/assign (Khoa) — { internship_ids, lecturer_id | null }; một mã sai thì không phân ai
exports.assign = handle('assignLecturer', async (req, res) => {
  const ids = [...new Set(req.body.internship_ids)];
  const lecturerId = req.body.lecturer_id;
  let lecturer = null;
  if (lecturerId !== null) {
    [[lecturer]] = await pool.query("SELECT l.*, u.email FROM lecturers l JOIN users u ON u.id = l.user_id WHERE l.id = ? AND u.status = 'active'", [lecturerId]);
    if (!lecturer) throw new HttpError(400, 'Giảng viên không tồn tại hoặc tài khoản đang bị khoá');
  }

  const conn = await pool.getConnection();
  let changed;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT i.id, i.status, i.lecturer_id, c.user_id AS candidate_user_id
       FROM internships i JOIN applications a ON a.id = i.application_id JOIN candidates c ON c.id = a.candidate_id
       WHERE i.id IN (?) ORDER BY i.id FOR UPDATE OF i`,
      [ids]
    );
    if (rows.length !== ids.length) throw new HttpError(404, 'Có kỳ thực tập không tồn tại');
    if (rows.some((r) => !['pending', 'active'].includes(r.status))) throw new HttpError(409, 'Chỉ phân được giảng viên cho kỳ chờ xác nhận hoặc đang diễn ra');
    changed = rows.filter((r) => r.lecturer_id !== lecturerId);
    if (changed.length > 0) await conn.query('UPDATE internships SET lecturer_id = ? WHERE id IN (?)', [lecturerId, changed.map((r) => r.id)]);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  if (lecturer && changed.length > 0) {
    // Giảng viên nhận một thông báo cho cả đợt phân, mỗi sinh viên một thông báo
    const notices = [
      { userId: lecturer.user_id, refId: changed.length === 1 ? changed[0].id : null, title: 'Phân công hướng dẫn thực tập', body: `Khoa đã phân cho bạn ${changed.length} sinh viên thực tập.` },
      ...changed.map((r) => ({ userId: r.candidate_user_id, refId: r.id, title: 'Giảng viên hướng dẫn thực tập', body: `${lecturer.full_name} (${lecturer.email}) hướng dẫn kỳ thực tập của bạn.` }))
    ];
    for (const notice of notices) {
      await notify({ senderId: req.user.id, type: 'internship', ...notice }).catch((err) => console.error('assign notify error:', err));
    }
  }
  res.json({ success: true, message: lecturer ? `Đã phân ${ids.length} sinh viên cho ${lecturer.full_name}` : `Đã bỏ phân công ${ids.length} sinh viên` });
});

// POST /api/internships/:id/stop (Khoa) — { reason }
exports.stop = handle('stopInternship', async (req, res) => {
  await change(req, async (row, conn) => {
    requireStatus(row, 'active', 'Chỉ dừng được kỳ thực tập đang diễn ra');
    await conn.query("UPDATE internships SET status = 'stopped', stop_reason = ? WHERE id = ?", [req.body.reason, row.id]);
    const body = `Khoa đã dừng kỳ thực tập "${row.job_title}" tại ${row.company_name}. Lý do: ${req.body.reason}`;
    return [
      { userId: row.candidate_user_id, title: 'Kỳ thực tập đã dừng', body },
      { userId: row.company_user_id, title: `Dừng thực tập: ${row.candidate_name}`, body },
      ...(row.lecturer_user_id ? [{ userId: row.lecturer_user_id, title: `Dừng thực tập: ${row.candidate_name}`, body }] : [])
    ];
  });
  res.json({ success: true, message: 'Đã dừng kỳ thực tập' });
});
