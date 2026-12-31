const { pool } = require('../config/db');
const { JOB_LIST_COLUMNS } = require('../services/jobColumns');

// GET /api/companies
exports.getCompanies = async (req, res) => {
  try {
    const { keyword, industry } = req.query;
    let where = [];
    let params = [];

    if (keyword) {
      where.push('(name LIKE ? OR description LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    if (industry) {
      where.push('industry LIKE ?');
      params.push(`%${industry}%`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sql = `
      SELECT c.*,
             (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'approved' AND j.is_deleted = 0 AND (j.deadline IS NULL OR j.deadline >= CURDATE())) AS active_jobs_count
      FROM companies c
      ${whereSql}
      ORDER BY c.id ASC
    `;

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('getCompanies error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// Sinh viên đã trúng tuyển ở công ty (qua hệ thống) mới được đánh giá
async function wasHiredBy(candidateId, companyId) {
  const [rows] = await pool.query(
    `SELECT 1 FROM applications a JOIN jobs j ON j.id = a.job_id
     WHERE a.candidate_id = ? AND j.company_id = ? AND a.status = 'accepted' LIMIT 1`,
    [candidateId, companyId]
  );
  return rows.length > 0;
}

// GET /api/companies/:id
exports.getCompanyById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query('SELECT * FROM companies WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy doanh nghiệp' });
    }

    const company = rows[0];
    const candidateId = req.user?.candidate_id || 0;

    // Get active jobs of this company
    const [jobs] = await pool.query(
      `SELECT ${JOB_LIST_COLUMNS}, cat.name AS category_name,
              comp.name AS company_name, comp.logo_url AS company_logo,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count,
              (SELECT COUNT(*) FROM saved_jobs sj WHERE sj.job_id = j.id AND sj.candidate_id = ?) AS is_saved,
              (SELECT a.status FROM applications a WHERE a.job_id = j.id AND a.candidate_id = ? LIMIT 1) AS application_status
       FROM jobs j
       LEFT JOIN categories cat ON j.category_id = cat.id
       LEFT JOIN companies comp ON j.company_id = comp.id
       WHERE j.company_id = ? AND j.status = 'approved' AND j.is_deleted = 0
       ORDER BY j.created_at DESC`,
      [candidateId, candidateId, id]
    );

    const [photos] = await pool.query(
      'SELECT id, url, caption FROM company_photos WHERE company_id = ? ORDER BY id',
      [id]
    );
    // Số sinh viên trúng tuyển qua hệ thống (đếm theo người, một người trúng 2 tin vẫn tính 1)
    const [[hired]] = await pool.query(
      `SELECT COUNT(DISTINCT a.candidate_id) AS total
       FROM applications a JOIN jobs j ON j.id = a.job_id
       WHERE j.company_id = ? AND a.status = 'accepted'`,
      [id]
    );

    const [[follow]] = await pool.query(
      `SELECT COUNT(*) AS follower_count,
              COALESCE(SUM(candidate_id = ?), 0) AS is_following
       FROM company_follows WHERE company_id = ?`,
      [candidateId, id]
    );

    res.json({
      success: true,
      data: {
        ...company,
        jobs,
        photos,
        hired_count: Number(hired.total),
        follower_count: Number(follow.follower_count),
        is_following: Number(follow.is_following) > 0,
        was_hired: candidateId ? await wasHiredBy(candidateId, id) : false
      }
    });
  } catch (error) {
    console.error('getCompanyById error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/companies/:id/reviews
exports.getCompanyReviews = async (req, res) => {
  try {
    const { id } = req.params;
    const [reviews] = await pool.query(
      `SELECT cr.*, cand.full_name AS candidate_name, cand.university, cand.avatar_url AS candidate_avatar
       FROM company_reviews cr
       JOIN candidates cand ON cr.candidate_id = cand.id
       WHERE cr.company_id = ?
       ORDER BY cr.created_at DESC`,
      [id]
    );

    const [[{ avg_rating, total_reviews }]] = await pool.query(
      `SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS total_reviews
       FROM company_reviews WHERE company_id = ?`,
      [id]
    );

    res.json({
      success: true,
      data: {
        avg_rating: avg_rating === null ? null : Number(avg_rating), // null: chưa có đánh giá nào
        total_reviews,
        reviews
      }
    });
  } catch (error) {
    console.error('getCompanyReviews error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy đánh giá doanh nghiệp' });
  }
};

// POST /api/companies/:id/reviews
exports.addCompanyReview = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên/sinh viên mới có quyền gửi đánh giá doanh nghiệp' });
    }

    const { id } = req.params;
    const { rating = 5, comment } = req.body;

    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Điểm đánh giá phải là số nguyên từ 1 đến 5 sao' });
    }

    if (!comment || typeof comment !== 'string' || comment.trim().length < 5) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập nhận xét bằng chữ ít nhất 5 ký tự' });
    }

    // Kiểm tra doanh nghiệp tồn tại
    const [comp] = await pool.query('SELECT id FROM companies WHERE id = ?', [id]);
    if (comp.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông tin doanh nghiệp' });
    }

    // Kiểm tra xem sinh viên đã đánh giá công ty này chưa (mỗi sinh viên chỉ đánh giá 1 lần)
    const [existing] = await pool.query(
      'SELECT id FROM company_reviews WHERE company_id = ? AND candidate_id = ?',
      [id, candidateId]
    );
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã đánh giá doanh nghiệp này rồi. Mỗi sinh viên chỉ gửi tối đa 1 đánh giá cho mỗi công ty.'
      });
    }

    if (!(await wasHiredBy(candidateId, id))) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ sinh viên đã trúng tuyển vào doanh nghiệp này mới gửi được đánh giá'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO company_reviews (company_id, candidate_id, rating, comment)
       VALUES (?, ?, ?, ?)`,
      [id, candidateId, numRating, comment.trim()]
    );

    res.status(201).json({
      success: true,
      message: 'Cảm ơn bạn đã gửi đánh giá môi trường thực tập!',
      data: { id: result.insertId }
    });
  } catch (error) {
    // Hai request gửi cùng lúc vẫn bị chặn bởi UNIQUE (company_id, candidate_id)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Bạn đã đánh giá doanh nghiệp này rồi.' });
    }
    console.error('addCompanyReview error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi gửi đánh giá' });
  }
};

