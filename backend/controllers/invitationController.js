// Lời mời ứng tuyển: doanh nghiệp mời một sinh viên tìm được vào một tin đang mở.
// Sinh viên nhận thì nộp đơn như bình thường (nộp đơn tự đánh dấu lời mời là đã nhận), hoặc từ chối.
const { pool } = require('../config/db');
const { notify } = require('../services/notificationService');

const DAILY_LIMIT = 30;

// POST /api/invitations (doanh nghiệp)
exports.createInvitation = async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const { job_id: jobId, candidate_id: candidateId, message } = req.body;

    const [[job]] = await pool.query(
      `SELECT id, title, status, deadline, is_deleted,
              (deadline IS NOT NULL AND deadline < CURDATE()) AS expired
       FROM jobs WHERE id = ? AND company_id = ?`,
      [jobId, companyId]
    );
    if (!job || job.is_deleted) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tin tuyển dụng của bạn' });
    }
    if (job.status !== 'approved' || job.expired) {
      return res.status(400).json({ success: false, message: 'Chỉ mời được vào tin đã duyệt và còn hạn nộp' });
    }

    // Sinh viên đã tắt "Cho doanh nghiệp tìm thấy tôi" coi như không tồn tại với doanh nghiệp
    const [[candidate]] = await pool.query(
      `SELECT c.id, c.user_id, c.full_name FROM candidates c JOIN users u ON u.id = c.user_id
       WHERE c.id = ? AND c.is_discoverable = 1 AND u.status = 'active'`,
      [candidateId]
    );
    if (!candidate) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sinh viên hoặc sinh viên không nhận lời mời' });
    }

    const [[applied]] = await pool.query('SELECT id FROM applications WHERE job_id = ? AND candidate_id = ?', [jobId, candidateId]);
    if (applied) {
      return res.status(409).json({ success: false, message: 'Sinh viên này đã nộp đơn vào tin này rồi' });
    }

    const [[today]] = await pool.query(
      'SELECT COUNT(*) AS total FROM job_invitations WHERE company_id = ? AND created_at >= CURDATE()',
      [companyId]
    );
    if (Number(today.total) >= DAILY_LIMIT) {
      return res.status(429).json({ success: false, message: `Mỗi ngày chỉ gửi được tối đa ${DAILY_LIMIT} lời mời. Thử lại vào ngày mai.` });
    }

    let result;
    try {
      [result] = await pool.query(
        'INSERT INTO job_invitations (job_id, company_id, candidate_id, message) VALUES (?, ?, ?, ?)',
        [jobId, companyId, candidateId, message || null]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, message: 'Bạn đã mời sinh viên này vào tin này rồi' });
      }
      throw err;
    }

    await notify({
      userId: candidate.user_id,
      senderId: req.user.id,
      title: `${req.user.company_name || 'Một doanh nghiệp'} mời bạn ứng tuyển`,
      body: `Vị trí "${job.title}"${message ? `: ${message}` : ''}`,
      type: 'invitation',
      refId: result.insertId
    });

    res.status(201).json({
      success: true,
      message: `Đã gửi lời mời tới ${candidate.full_name}`,
      data: { id: result.insertId, job_id: jobId, candidate_id: candidateId, status: 'pending' }
    });
  } catch (error) {
    console.error('createInvitation error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi gửi lời mời' });
  }
};

// GET /api/invitations — sinh viên: lời mời nhận được; doanh nghiệp: lời mời đã gửi
exports.listInvitations = async (req, res) => {
  try {
    const order = "ORDER BY (i.status = 'pending') DESC, i.created_at DESC";
    if (req.user.role === 'candidate') {
      const [rows] = await pool.query(
        `SELECT i.id, i.job_id, i.message, i.status, i.created_at, i.responded_at,
                j.title AS job_title, j.location, j.job_type, j.deadline,
                (j.status = 'approved' AND j.is_deleted = 0 AND (j.deadline IS NULL OR j.deadline >= CURDATE())) AS job_open,
                comp.id AS company_id, comp.name AS company_name, comp.logo_url AS company_logo
         FROM job_invitations i
         JOIN jobs j ON j.id = i.job_id
         JOIN companies comp ON comp.id = i.company_id
         WHERE i.candidate_id = ?
         ${order}`,
        [req.user.candidate_id]
      );
      return res.json({ success: true, data: rows });
    }

    const [rows] = await pool.query(
      `SELECT i.id, i.job_id, i.candidate_id, i.message, i.status, i.created_at, i.responded_at,
              j.title AS job_title,
              c.full_name AS candidate_name, c.avatar_url AS candidate_avatar, c.major, c.university
       FROM job_invitations i
       JOIN jobs j ON j.id = i.job_id
       JOIN candidates c ON c.id = i.candidate_id
       WHERE i.company_id = ?
       ${order}`,
      [req.user.company_id]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('listInvitations error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tải lời mời' });
  }
};

// PATCH /api/invitations/:id (sinh viên) — { status: 'accepted' | 'declined' }
exports.respondInvitation = async (req, res) => {
  try {
    const { status } = req.body;
    const [[invite]] = await pool.query(
      `SELECT i.*, j.title AS job_title, comp.user_id AS company_user_id
       FROM job_invitations i
       JOIN jobs j ON j.id = i.job_id
       JOIN companies comp ON comp.id = i.company_id
       WHERE i.id = ? AND i.candidate_id = ?`,
      [req.params.id, req.user.candidate_id]
    );
    if (!invite) return res.status(404).json({ success: false, message: 'Không tìm thấy lời mời' });
    if (invite.status !== 'pending') {
      return res.status(409).json({ success: false, message: 'Bạn đã trả lời lời mời này rồi' });
    }

    await pool.query(
      "UPDATE job_invitations SET status = ?, responded_at = NOW() WHERE id = ? AND status = 'pending'",
      [status, invite.id]
    );

    // Nhận lời mời thì doanh nghiệp sẽ được báo khi sinh viên nộp đơn; chỉ cần báo khi từ chối
    if (status === 'declined') {
      await notify({
        userId: invite.company_user_id,
        senderId: req.user.id,
        title: 'Sinh viên đã từ chối lời mời',
        body: `${req.user.candidate_name || 'Sinh viên'} từ chối lời mời vào "${invite.job_title}"`,
        type: 'invitation',
        refId: invite.id
      });
    }

    res.json({ success: true, data: { id: invite.id, job_id: invite.job_id, status } });
  } catch (error) {
    console.error('respondInvitation error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi trả lời lời mời' });
  }
};

exports.DAILY_LIMIT = DAILY_LIMIT;
