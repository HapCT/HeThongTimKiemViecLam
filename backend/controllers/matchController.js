const { pool } = require('../config/db');
const { getOrCreateMatch, getStoredMatch, isConfigured, CvMatchError } = require('../services/cvMatchService');

function sendError(res, err, logLabel) {
  if (err instanceof CvMatchError) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(`${logLabel}:`, err);
  return res.status(500).json({ success: false, message: 'Lỗi server khi đánh giá CV' });
}

// Đơn ứng tuyển kèm company_id của tin, để kiểm doanh nghiệp có quyền xem không
async function loadApplicationForCompany(req, res) {
  const [rows] = await pool.query(
    `SELECT a.id, a.cv_id, a.job_id, j.company_id
     FROM applications a JOIN jobs j ON j.id = a.job_id
     WHERE a.id = ?`,
    [req.params.applicationId]
  );
  const app = rows[0];
  if (!app) {
    res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ ứng tuyển' });
    return null;
  }
  if (req.user.role !== 'admin' && app.company_id !== req.user.company_id) {
    res.status(403).json({ success: false, message: 'Bạn không có quyền xem hồ sơ của doanh nghiệp khác' });
    return null;
  }
  return app;
}

// POST /api/matches/check — sinh viên kiểm tra CV của mình với một tin đang mở
exports.checkMatch = async (req, res) => {
  try {
    const { job_id: jobId, cv_id: cvId } = req.body;
    const [[cv]] = await pool.query('SELECT id FROM cvs WHERE id = ? AND candidate_id = ?', [cvId, req.user.candidate_id]);
    if (!cv) return res.status(404).json({ success: false, message: 'Không tìm thấy CV của bạn' });

    const [[job]] = await pool.query("SELECT id FROM jobs WHERE id = ? AND status = 'approved' AND is_deleted = 0", [jobId]);
    if (!job) return res.status(404).json({ success: false, message: 'Tin tuyển dụng không tồn tại hoặc chưa được công khai' });

    const { match, cached } = await getOrCreateMatch(cvId, jobId);
    res.json({ success: true, data: { ...match, cached } });
  } catch (err) {
    sendError(res, err, 'checkMatch error');
  }
};

// GET /api/matches/application/:applicationId — doanh nghiệp xem kết quả đã chấm (không gọi AI)
exports.getApplicationMatch = async (req, res) => {
  try {
    const app = await loadApplicationForCompany(req, res);
    if (!app) return;
    const match = await getStoredMatch(app.cv_id, app.job_id);
    res.json({ success: true, data: match, meta: { ai_configured: isConfigured() } });
  } catch (err) {
    sendError(res, err, 'getApplicationMatch error');
  }
};

// POST /api/matches/application/:applicationId — doanh nghiệp yêu cầu chấm (hoặc chấm lại nếu CV/tin đã đổi)
exports.scoreApplication = async (req, res) => {
  try {
    const app = await loadApplicationForCompany(req, res);
    if (!app) return;
    const { match, cached } = await getOrCreateMatch(app.cv_id, app.job_id);
    res.json({ success: true, data: { ...match, cached } });
  } catch (err) {
    sendError(res, err, 'scoreApplication error');
  }
};
