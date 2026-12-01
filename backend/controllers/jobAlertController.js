const { pool } = require('../config/db');
const { MAX_ALERTS_PER_CANDIDATE, describeAlert, getRecommendations } = require('../services/jobAlertService');

async function listForCandidate(candidateId) {
  const [rows] = await pool.query(
    `SELECT al.*, cat.name AS category_name,
            (SELECT COUNT(*) FROM job_alert_hits h WHERE h.alert_id = al.id) AS hit_count
     FROM job_alerts al LEFT JOIN categories cat ON cat.id = al.category_id
     WHERE al.candidate_id = ? ORDER BY al.created_at DESC, al.id DESC`,
    [candidateId]
  );
  return rows.map((r) => ({ ...r, is_active: Boolean(r.is_active), hit_count: Number(r.hit_count), label: describeAlert(r) }));
}

// GET /api/job-alerts
exports.listAlerts = async (req, res) => {
  try {
    res.json({ success: true, data: await listForCandidate(req.user.candidate_id), meta: { max: MAX_ALERTS_PER_CANDIDATE } });
  } catch (err) {
    console.error('listAlerts error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// POST /api/job-alerts
exports.createAlert = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    const a = req.body;
    const values = ['keyword', 'location', 'job_type', 'category_id', 'min_salary', 'max_salary'].map((k) => a[k] ?? null);

    if (a.min_salary && a.max_salary && a.min_salary > a.max_salary) {
      return res.status(400).json({ success: false, message: 'Lương tối thiểu phải nhỏ hơn lương tối đa' });
    }
    if (a.category_id) {
      const [[cat]] = await pool.query('SELECT id FROM categories WHERE id = ?', [a.category_id]);
      if (!cat) return res.status(400).json({ success: false, message: 'Ngành nghề không tồn tại' });
    }
    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM job_alerts WHERE candidate_id = ?', [candidateId]);
    if (total >= MAX_ALERTS_PER_CANDIDATE) {
      return res.status(400).json({ success: false, message: `Bạn đã có ${MAX_ALERTS_PER_CANDIDATE} cảnh báo. Xoá bớt một cảnh báo rồi tạo mới.` });
    }

    // Trùng hệt một cảnh báo đã có thì không tạo thêm (<=> so sánh được cả NULL)
    const [dup] = await pool.query(
      `SELECT id FROM job_alerts WHERE candidate_id = ?
         AND keyword <=> ? AND location <=> ? AND job_type <=> ? AND category_id <=> ? AND min_salary <=> ? AND max_salary <=> ?`,
      [candidateId, ...values]
    );
    if (dup.length > 0) return res.status(409).json({ success: false, message: 'Bạn đã có cảnh báo với đúng các điều kiện này' });

    const [result] = await pool.query(
      `INSERT INTO job_alerts (candidate_id, keyword, location, job_type, category_id, min_salary, max_salary)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [candidateId, ...values]
    );
    const created = (await listForCandidate(candidateId)).find((x) => x.id === result.insertId);
    res.status(201).json({ success: true, message: 'Đã lưu cảnh báo. Bạn sẽ nhận thông báo khi có tin mới khớp.', data: created });
  } catch (err) {
    console.error('createAlert error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lưu cảnh báo' });
  }
};

// PATCH /api/job-alerts/:id  { is_active }
exports.updateAlert = async (req, res) => {
  try {
    const [result] = await pool.query(
      'UPDATE job_alerts SET is_active = ? WHERE id = ? AND candidate_id = ?',
      [req.body.is_active ? 1 : 0, req.params.id, req.user.candidate_id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy cảnh báo' });
    res.json({ success: true, message: req.body.is_active ? 'Đã bật cảnh báo' : 'Đã tắt cảnh báo' });
  } catch (err) {
    console.error('updateAlert error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// DELETE /api/job-alerts/:id
exports.deleteAlert = async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM job_alerts WHERE id = ? AND candidate_id = ?', [req.params.id, req.user.candidate_id]);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy cảnh báo' });
    res.json({ success: true, message: 'Đã xoá cảnh báo' });
  } catch (err) {
    console.error('deleteAlert error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/job-alerts/recommendations — "Gợi ý cho bạn"
exports.recommendations = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 6, 1), 12);
    res.json({ success: true, data: await getRecommendations(req.user.candidate_id, limit) });
  } catch (err) {
    console.error('recommendations error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy gợi ý việc làm' });
  }
};
