// Sinh viên quan tâm (theo dõi) công ty: nhận thông báo khi công ty có tin mới được duyệt,
// và công ty thấy sinh viên này trong lọc "Sinh viên quan tâm" ở trang Tìm ứng viên.
const { pool } = require('../config/db');

async function companyExists(companyId) {
  const [[row]] = await pool.query('SELECT id FROM companies WHERE id = ?', [companyId]);
  return Boolean(row);
}

const followerCount = async (companyId) => {
  const [[row]] = await pool.query('SELECT COUNT(*) AS total FROM company_follows WHERE company_id = ?', [companyId]);
  return Number(row.total);
};

// POST /api/companies/:id/follow
exports.follow = async (req, res) => {
  try {
    const companyId = Number(req.params.id);
    if (!(await companyExists(companyId))) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy doanh nghiệp' });
    }
    // INSERT IGNORE: bấm hai lần vẫn chỉ một dòng
    await pool.query('INSERT IGNORE INTO company_follows (candidate_id, company_id) VALUES (?, ?)', [req.user.candidate_id, companyId]);
    res.json({ success: true, message: 'Đã quan tâm doanh nghiệp', data: { is_following: true, follower_count: await followerCount(companyId) } });
  } catch (error) {
    console.error('follow error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi quan tâm doanh nghiệp' });
  }
};

// DELETE /api/companies/:id/follow
exports.unfollow = async (req, res) => {
  try {
    const companyId = Number(req.params.id);
    await pool.query('DELETE FROM company_follows WHERE candidate_id = ? AND company_id = ?', [req.user.candidate_id, companyId]);
    res.json({ success: true, message: 'Đã bỏ quan tâm', data: { is_following: false, follower_count: await followerCount(companyId) } });
  } catch (error) {
    console.error('unfollow error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi bỏ quan tâm' });
  }
};

// GET /api/companies/following — công ty sinh viên đang quan tâm
exports.listFollowing = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.logo_url, c.industry, c.address, f.created_at AS followed_at,
              (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'approved' AND j.is_deleted = 0
                 AND (j.deadline IS NULL OR j.deadline >= CURDATE())) AS active_jobs_count
       FROM company_follows f
       JOIN companies c ON c.id = f.company_id
       WHERE f.candidate_id = ?
       ORDER BY f.created_at DESC`,
      [req.user.candidate_id]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('listFollowing error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tải danh sách quan tâm' });
  }
};

exports.followerCount = followerCount;
