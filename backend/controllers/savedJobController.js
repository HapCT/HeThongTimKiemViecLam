const { pool } = require('../config/db');

// POST /api/saved-jobs/toggle (Hỗ trợ cả body { job_id } hoặc params :jobId)
exports.toggleSaveJob = async (req, res) => {
  let conn;
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có thể lưu việc làm' });
    }

    const jobId = Number(req.body?.job_id || req.params?.jobId);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp job_id' });
    }

    // Khoá theo sinh viên: bấm dồn dập thì xử lý lần lượt, không khoá chéo nhau trong MySQL
    conn = await pool.getConnection();
    await conn.beginTransaction();
    await conn.query('SELECT id FROM candidates WHERE id = ? FOR UPDATE', [candidateId]);

    const [existing] = await conn.query('SELECT * FROM saved_jobs WHERE candidate_id = ? AND job_id = ?', [candidateId, jobId]);

    // Nếu đã lưu thì luôn cho phép bỏ lưu bất kể trạng thái tin
    if (existing.length > 0) {
      await conn.query('DELETE FROM saved_jobs WHERE candidate_id = ? AND job_id = ?', [candidateId, jobId]);
      await conn.commit();
      return res.json({ success: true, message: 'Đã bỏ lưu tin tuyển dụng', data: { is_saved: false } });
    }

    // Nếu chưa lưu: chỉ cho lưu tin approved và chưa bị xóa; ngược lại trả 404
    const [jobs] = await conn.query('SELECT id, status, is_deleted FROM jobs WHERE id = ?', [jobId]);
    if (jobs.length === 0 || jobs[0].is_deleted === 1 || jobs[0].status !== 'approved') {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Tin tuyển dụng không tồn tại hoặc chưa được công khai' });
    }

    await conn.query('INSERT INTO saved_jobs (candidate_id, job_id) VALUES (?, ?)', [candidateId, jobId]);
    await conn.commit();
    return res.json({ success: true, message: 'Đã lưu việc làm vào mục yêu thích', data: { is_saved: true } });
  } catch (error) {
    if (conn) await conn.rollback();
    console.error('toggleSaveJob error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  } finally {
    if (conn) conn.release();
  }
};

// GET /api/saved-jobs
exports.getSavedJobs = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có danh sách yêu thích' });
    }

    // Chỉ trả đầy đủ nội dung nếu tin approved; nếu tin bị đóng/gỡ thì trả dạng rút gọn (ẩn nội dung chi tiết)
    const sql = `
      SELECT j.id,
             j.title,
             j.status,
             j.company_id,
             comp.name AS company_name,
             comp.logo_url AS company_logo,
             comp.address AS company_address,
             sj.saved_at,
             1 AS is_saved,
             CASE WHEN j.status = 'approved' AND (j.deadline IS NULL OR j.deadline >= CURDATE()) THEN 1 ELSE 0 END AS is_available,
             CASE WHEN j.status = 'approved' THEN j.description ELSE NULL END AS description,
             CASE WHEN j.status = 'approved' THEN j.requirements ELSE NULL END AS requirements,
             CASE WHEN j.status = 'approved' THEN j.benefits ELSE NULL END AS benefits,
             CASE WHEN j.status = 'approved' THEN j.duration_months ELSE NULL END AS duration_months,
             CASE WHEN j.status = 'approved' THEN j.start_date ELSE NULL END AS start_date,
             CASE WHEN j.status = 'approved' THEN j.sessions_per_week ELSE NULL END AS sessions_per_week,
             CASE WHEN j.status = 'approved' THEN j.supports_report ELSE NULL END AS supports_report,
             CASE WHEN j.status = 'approved' THEN j.skills ELSE NULL END AS skills,
             CASE WHEN j.status = 'approved' THEN j.salary_min ELSE NULL END AS salary_min,
             CASE WHEN j.status = 'approved' THEN j.salary_max ELSE NULL END AS salary_max,
             CASE WHEN j.status = 'approved' THEN j.salary_negotiable ELSE 0 END AS salary_negotiable,
             CASE WHEN j.status = 'approved' THEN j.location ELSE NULL END AS location,
             CASE WHEN j.status = 'approved' THEN j.job_type ELSE NULL END AS job_type,
             CASE WHEN j.status = 'approved' THEN j.deadline ELSE NULL END AS deadline,
             CASE WHEN j.status = 'approved' THEN cat.name ELSE NULL END AS category_name,
             CASE WHEN j.status = 'approved' THEN (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) ELSE 0 END AS applicant_count
      FROM saved_jobs sj
      JOIN jobs j ON sj.job_id = j.id
      JOIN companies comp ON j.company_id = comp.id
      LEFT JOIN categories cat ON j.category_id = cat.id
      WHERE sj.candidate_id = ? AND j.is_deleted = 0
      ORDER BY sj.saved_at DESC
    `;

    const [rows] = await pool.query(sql, [candidateId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('getSavedJobs error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};
