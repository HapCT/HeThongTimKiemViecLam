const { pool } = require('../config/db');
const { notify } = require('../services/notificationService');
const { sendInterviewEmail } = require('../services/emailService');

// POST /api/interviews (Company schedules interview)
exports.scheduleInterview = async (req, res) => {
  try {
    let { application_id, scheduled_at, format = 'online', location, note } = req.body;
    if (format !== 'offline') {
      format = 'online';
    }

    if (!application_id || !scheduled_at || !location) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp mã đơn ứng tuyển, thời gian và địa điểm/link phỏng vấn' });
    }

    if (new Date(scheduled_at).getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Thời gian phỏng vấn phải ở phía trước' });
    }

    const [apps] = await pool.query(
      `SELECT a.*, j.title AS job_title, j.company_id, c.user_id AS candidate_user_id, c.full_name AS candidate_name, u.email AS candidate_email, comp.name AS company_name
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       JOIN companies comp ON j.company_id = comp.id
       JOIN candidates c ON a.candidate_id = c.id
       JOIN users u ON c.user_id = u.id
       WHERE a.id = ?`,
      [application_id]
    );

    if (apps.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ ứng tuyển' });
    }

    const app = apps[0];

    // Check ownership: only the company that owns the job (or admin) can schedule an interview
    if (req.user.role !== 'admin' && app.company_id !== req.user.company_id) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền đặt lịch phỏng vấn cho hồ sơ của doanh nghiệp khác' });
    }

    // Hồ sơ đã có kết quả cuối (accepted/rejected) không được kéo ngược về "interview"
    if (!['submitted', 'viewed', 'interview'].includes(app.status)) {
      return res.status(409).json({
        success: false,
        code: 'INVALID_STATUS_TRANSITION',
        message: `Không thể đặt lịch phỏng vấn cho hồ sơ đang ở trạng thái "${app.status}"`
      });
    }

    const [result] = await pool.query(
      `INSERT INTO interviews (application_id, scheduled_at, format, location, note, status)
       VALUES (?, ?, ?, ?, ?, 'scheduled')`,
      [application_id, scheduled_at, format, location, note || null]
    );

    // Also set application status to interview
    await pool.query("UPDATE applications SET status = 'interview' WHERE id = ?", [application_id]);

    // Send notification to candidate in DB
    await notify({
      userId: app.candidate_user_id,
      senderId: req.user.id,
      title: `Lời mời phỏng vấn từ ${app.company_name}`,
      body: `Bạn có lịch phỏng vấn vị trí "${app.job_title}" vào lúc ${scheduled_at}. Hình thức: ${format === 'online' ? 'trực tuyến' : 'trực tiếp'}. Chi tiết: ${location}`,
      type: 'interview',
      refId: result.insertId
    });

    // Send real/simulated email to candidate
    sendInterviewEmail({
      toEmail: app.candidate_email,
      candidateName: app.candidate_name,
      companyName: app.company_name,
      jobTitle: app.job_title,
      scheduledAt: scheduled_at,
      format,
      location,
      note
    }).catch(err => console.error('Email sending error:', err));

    res.status(201).json({
      success: true,
      message: 'Đặt lịch phỏng vấn thành công',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('scheduleInterview error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi đặt lịch phỏng vấn' });
  }
};

// GET /api/interviews/candidate
exports.getCandidateInterviews = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có danh sách phỏng vấn' });
    }

    const sql = `
      SELECT i.*,
             j.title AS job_title, j.job_type,
             comp.name AS company_name, comp.logo_url AS company_logo, comp.address AS company_address,
             a.id AS application_id, a.status AS application_status
      FROM interviews i
      JOIN applications a ON i.application_id = a.id
      JOIN jobs j ON a.job_id = j.id
      JOIN companies comp ON j.company_id = comp.id
      WHERE a.candidate_id = ?
      ORDER BY i.scheduled_at ASC
    `;

    const [rows] = await pool.query(sql, [candidateId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('getCandidateInterviews error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/interviews/company (Company & Admin)
exports.getCompanyInterviews = async (req, res) => {
  try {
    let whereClauses = [];
    const params = [];

    if (req.user.role === 'admin') {
      const { company_id } = req.query;
      if (company_id) {
        whereClauses.push('j.company_id = ?');
        params.push(company_id);
      }
    } else {
      const companyId = req.user.company_id;
      if (!companyId) {
        return res.status(403).json({ success: false, message: 'Chỉ doanh nghiệp mới có danh sách phỏng vấn' });
      }
      whereClauses.push('j.company_id = ?');
      params.push(companyId);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const sql = `
      SELECT i.*,
             j.title AS job_title,
             c.full_name AS candidate_name, c.phone AS candidate_phone, c.university, c.major,
             c.avatar_url AS candidate_avatar, u.email AS candidate_email,
             a.id AS application_id
      FROM interviews i
      JOIN applications a ON i.application_id = a.id
      JOIN jobs j ON a.job_id = j.id
      JOIN candidates c ON a.candidate_id = c.id
      JOIN users u ON c.user_id = u.id
      ${whereSql}
      ORDER BY i.scheduled_at ASC
    `;

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('getCompanyInterviews error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// PATCH /api/interviews/:id/status
// Báo cho bên kia khi lịch đổi trạng thái: sinh viên trả lời thì báo công ty, công ty huỷ hoặc đặt lại thì báo sinh viên.
// 'done' chỉ là công ty tự ghi nhận nên không báo.
async function notifyInterviewChange(interview, status, user) {
  const when = new Date(interview.scheduled_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  const slot = `vị trí "${interview.job_title}" lúc ${when}`;
  const byCandidate = user.role === 'candidate';
  const text = byCandidate
    ? {
      confirmed: [`${interview.candidate_name} đã xác nhận lịch phỏng vấn`, `Lịch phỏng vấn ${slot}.`],
      declined: [`${interview.candidate_name} đã từ chối lịch phỏng vấn`, `Lịch phỏng vấn ${slot}. Bạn có thể nhắn tin để hẹn giờ khác.`]
    }[status]
    : {
      cancelled: [`${interview.company_name} đã huỷ lịch phỏng vấn`, `Lịch phỏng vấn ${slot} không còn hiệu lực.`],
      scheduled: [`${interview.company_name} đã đặt lại lịch phỏng vấn`, `Lịch phỏng vấn ${slot}. Vui lòng xác nhận tham gia.`]
    }[status];
  if (!text) return;
  await notify({
    userId: byCandidate ? interview.company_user_id : interview.candidate_user_id,
    senderId: user.id,
    title: text[0],
    body: text[1],
    type: 'interview',
    refId: interview.id
  });
}

exports.updateInterviewStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note } = req.body;

    if (!['scheduled', 'confirmed', 'declined', 'cancelled', 'done'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Trạng thái phỏng vấn không hợp lệ' });
    }

    const [interviews] = await pool.query(
      `SELECT i.*, a.candidate_id, j.company_id, j.title AS job_title,
              c.user_id AS candidate_user_id, c.full_name AS candidate_name,
              comp.user_id AS company_user_id, comp.name AS company_name
       FROM interviews i
       JOIN applications a ON i.application_id = a.id
       JOIN jobs j ON a.job_id = j.id
       JOIN candidates c ON c.id = a.candidate_id
       JOIN companies comp ON comp.id = j.company_id
       WHERE i.id = ?`,
      [id]
    );

    if (interviews.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lịch phỏng vấn' });
    }

    const interview = interviews[0];
    const userRole = req.user.role;

    if (userRole === 'candidate') {
      // Ứng viên chỉ xác nhận hoặc từ chối được lịch của chính mình
      if (interview.candidate_id !== req.user.candidate_id) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thao tác trên lịch phỏng vấn của ứng viên khác' });
      }
      if (!['confirmed', 'declined'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Ứng viên chỉ có thể xác nhận (confirmed) hoặc từ chối (declined) lịch phỏng vấn' });
      }
      if (['cancelled', 'done'].includes(interview.status)) {
        return res.status(409).json({ success: false, message: 'Lịch phỏng vấn này đã huỷ hoặc đã xong, không trả lời được nữa' });
      }
      if (new Date(interview.scheduled_at).getTime() < Date.now()) {
        return res.status(409).json({ success: false, message: 'Buổi phỏng vấn này đã qua giờ hẹn, không trả lời được nữa' });
      }
    } else if (userRole === 'company') {
      // Công ty chỉ đổi được lịch của công ty mình
      if (interview.company_id !== req.user.company_id) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thao tác trên lịch phỏng vấn của doanh nghiệp khác' });
      }
      if (!['scheduled', 'cancelled', 'done'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Doanh nghiệp chỉ có thể chuyển trạng thái sang scheduled, cancelled hoặc done' });
      }
    } else if (userRole !== 'admin') {
      return res.status(403).json({ success: false, message: 'Không có quyền thực hiện chức năng này' });
    }

    await pool.query(
      `UPDATE interviews
       SET status = ?, note = COALESCE(?, note)
       WHERE id = ?`,
      [status, note || null, id]
    );

    if (status !== interview.status) await notifyInterviewChange(interview, status, req.user);

    res.json({ success: true, message: `Đã cập nhật trạng thái phỏng vấn: ${status}` });
  } catch (error) {
    console.error('updateInterviewStatus error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};
