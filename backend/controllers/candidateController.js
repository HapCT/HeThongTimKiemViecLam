const { pool } = require('../config/db');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

// GET /api/candidates/search
// Recruiters can discover public candidate profiles without receiving private
// contact details or CV files before an application exists.
exports.searchCandidates = async (req, res) => {
  try {
    const rawPage = Number.parseInt(req.query.page, 10);
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(rawPage, 100000) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 12;
    const offset = (page - 1) * limit;

    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const major = typeof req.query.major === 'string' ? req.query.major.trim().slice(0, 100) : '';
    const university = typeof req.query.university === 'string' ? req.query.university.trim().slice(0, 150) : '';
    const minGpa = req.query.min_gpa === undefined || req.query.min_gpa === ''
      ? null
      : Number(req.query.min_gpa);
    const jobId = req.query.job_id === undefined || req.query.job_id === ''
      ? null
      : Number.parseInt(req.query.job_id, 10);

    if (minGpa !== null && (!Number.isFinite(minGpa) || minGpa < 0 || minGpa > 4)) {
      return res.status(400).json({ success: false, message: 'min_gpa phải nằm trong khoảng từ 0 đến 4' });
    }
    if (jobId !== null && (!Number.isInteger(jobId) || jobId <= 0)) {
      return res.status(400).json({ success: false, message: 'job_id không hợp lệ' });
    }

    let matchKeywords = [];
    if (jobId !== null) {
      const jobParams = [jobId];
      let jobSql = 'SELECT title, description, requirements, skills FROM jobs WHERE id = ? AND is_deleted = 0';
      if (req.user.role === 'company') {
        jobSql += ' AND company_id = ?';
        jobParams.push(req.user.company_id);
      }
      const [jobRows] = await pool.query(jobSql, jobParams);
      if (jobRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy tin tuyển dụng hoặc bạn không có quyền truy cập' });
      }

      const stopWords = new Set([
        'and', 'the', 'with', 'for', 'from', 'this', 'that', 'cần', 'có', 'và', 'của',
        'cho', 'với', 'các', 'một', 'những', 'được', 'trong', 'ứng', 'viên', 'kinh', 'nghiệm'
      ]);
      const jobText = [jobRows[0].skills?.join(' '), jobRows[0].title, jobRows[0].description, jobRows[0].requirements]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      matchKeywords = [...new Set(jobText.match(/[\p{L}\p{N}+#.]+/gu) || [])]
        .map((keyword) => keyword.replace(/^[+#.]+|[+#.]+$/g, ''))
        .filter((keyword) => keyword.length >= 3 && !stopWords.has(keyword))
        .slice(0, 12);
    }

    const filters = ['u.role = \'candidate\'', 'u.status = \'active\''];
    const filterParams = [];
    // Doanh nghiệp không thấy sinh viên đã tắt "Cho doanh nghiệp tìm thấy tôi" (admin vẫn thấy để quản lý)
    const companyId = req.user.role === 'company' ? req.user.company_id : null;
    if (companyId) filters.push('c.is_discoverable = 1');
    if (companyId && (req.query.followers === '1' || req.query.followers === 'true')) {
      filters.push('EXISTS (SELECT 1 FROM company_follows f WHERE f.candidate_id = c.id AND f.company_id = ?)');
      filterParams.push(companyId);
    }
    if (query) {
      filters.push('(c.full_name LIKE ? OR c.major LIKE ? OR c.university LIKE ? OR c.bio LIKE ?)');
      const pattern = `%${query}%`;
      filterParams.push(pattern, pattern, pattern, pattern);
    }
    if (major) {
      filters.push('c.major LIKE ?');
      filterParams.push(`%${major}%`);
    }
    if (university) {
      filters.push('c.university LIKE ?');
      filterParams.push(`%${university}%`);
    }
    if (minGpa !== null) {
      filters.push('c.gpa >= ?');
      filterParams.push(minGpa);
    }

    const whereSql = filters.join(' AND ');
    const profileTextSql = 'LOWER(CONCAT_WS(\' \', c.full_name, c.major, c.university, c.bio))';
    const matchScoreSql = matchKeywords.length > 0
      ? `(${matchKeywords.map(() => 'CASE WHEN ' + profileTextSql + ' LIKE ? THEN 10 ELSE 0 END').join(' + ')} + COALESCE(c.gpa, 0) * 2)`
      : 'COALESCE(c.gpa, 0) * 2';
    const matchParams = matchKeywords.map((keyword) => `%${keyword}%`);
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM candidates c
       JOIN users u ON u.id = c.user_id
       WHERE ${whereSql}`,
      filterParams
    );

    const [rows] = await pool.query(
      `SELECT c.id, c.full_name, c.university, c.major, c.graduation_year,
              c.gpa, c.bio, c.avatar_url,
              cv.id AS cv_id, cv.title AS cv_title,
              ${matchScoreSql} AS match_score,
              EXISTS (SELECT 1 FROM company_follows f WHERE f.candidate_id = c.id AND f.company_id = ?) AS is_follower,
              (SELECT GROUP_CONCAT(i.job_id) FROM job_invitations i WHERE i.candidate_id = c.id AND i.company_id = ?) AS invited_job_ids,
              (SELECT GROUP_CONCAT(a.job_id) FROM applications a JOIN jobs aj ON aj.id = a.job_id
                 WHERE a.candidate_id = c.id AND aj.company_id = ?) AS applied_job_ids
       FROM candidates c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN cvs cv ON cv.id = (
         SELECT cv2.id FROM cvs cv2
         WHERE cv2.candidate_id = c.id
         ORDER BY cv2.is_default DESC, cv2.updated_at DESC
         LIMIT 1
       )
       WHERE ${whereSql}
       ORDER BY match_score DESC, c.full_name ASC
       LIMIT ? OFFSET ?`,
      [...matchParams, companyId || 0, companyId || 0, companyId || 0, ...filterParams, limit, offset]
    );

    const total = Number(countRows[0]?.total || 0);
    // "1,4" -> [1, 4] để giao diện biết tin nào đã mời / sinh viên đã nộp
    const toIds = (value) => (value ? String(value).split(',').map(Number) : []);
    res.json({
      success: true,
      data: rows.map((row) => ({
        ...row,
        is_follower: Boolean(row.is_follower),
        invited_job_ids: toIds(row.invited_job_ids),
        applied_job_ids: toIds(row.applied_job_ids)
      })),
      meta: { page, limit, total, total_pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    console.error('searchCandidates error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tìm kiếm ứng viên' });
  }
};

// GET /api/candidates/cvs
exports.getCVs = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có danh sách CV' });
    }

    const [cvs] = await pool.query(
      'SELECT id, candidate_id, title, type, content, file_url, is_default, created_at, updated_at FROM cvs WHERE candidate_id = ? ORDER BY is_default DESC, updated_at DESC',
      [candidateId]
    );

    res.json({ success: true, data: cvs });
  } catch (error) {
    console.error('getCVs error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy danh sách CV' });
  }
};

// GET /api/candidates/cvs/:id
exports.getCVById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query('SELECT * FROM cvs WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy CV' });
    }

    const cv = rows[0];
    const user = req.user;

    // Chỉ chủ sở hữu CV, hoặc công ty đã nhận đơn ứng tuyển có CV đó, hoặc Admin mới được xem
    if (user.role === 'candidate') {
      if (cv.candidate_id !== user.candidate_id) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền xem CV của ứng viên khác' });
      }
    } else if (user.role === 'company') {
      const [applications] = await pool.query(
        `SELECT a.id FROM applications a
         JOIN jobs j ON a.job_id = j.id
         WHERE a.cv_id = ? AND j.company_id = ?`,
        [id, user.company_id]
      );
      if (applications.length === 0) {
        return res.status(403).json({ success: false, message: 'Doanh nghiệp chỉ được xem CV của ứng viên đã nộp vào tin của mình' });
      }
    } else if (user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
    }

    res.json({ success: true, data: cv });
  } catch (error) {
    console.error('getCVById error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy chi tiết CV' });
  }
};

// POST /api/candidates/cvs
exports.createCV = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có thể tạo CV' });
    }

    const { title, content, is_default = 0 } = req.body;
    if (!title) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tên/tiêu đề CV' });
    }

    if (is_default) {
      await pool.query('UPDATE cvs SET is_default = 0 WHERE candidate_id = ?', [candidateId]);
    }

    const jsonContent = typeof content === 'object' ? JSON.stringify(content) : content;

    // Không nhận file_url tùy ý từ client; CV tạo online luôn có type = 'created' và file_url = NULL
    const [result] = await pool.query(
      `INSERT INTO cvs (candidate_id, title, type, content, file_url, is_default)
       VALUES (?, ?, 'created', ?, NULL, ?)`,
      [candidateId, title, jsonContent || null, is_default ? 1 : 0]
    );

    res.status(201).json({
      success: true,
      message: 'Tạo CV thành công',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('createCV error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tạo CV' });
  }
};

// PUT /api/candidates/cvs/:id
exports.updateCV = async (req, res) => {
  try {
    const { id } = req.params;
    const candidateId = req.user.candidate_id;

    const [existing] = await pool.query('SELECT * FROM cvs WHERE id = ? AND candidate_id = ?', [id, candidateId]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy CV hoặc không có quyền' });
    }

    const { title, content, is_default } = req.body;

    if (is_default) {
      await pool.query('UPDATE cvs SET is_default = 0 WHERE candidate_id = ?', [candidateId]);
    }

    const jsonContent = typeof content === 'object' ? JSON.stringify(content) : content;

    // Giữ nguyên file_url gốc của hệ thống, không cho client ghi đè file_url tùy ý
    await pool.query(
      `UPDATE cvs
       SET title = COALESCE(?, title),
           content = COALESCE(?, content),
           is_default = COALESCE(?, is_default)
       WHERE id = ?`,
      [title, jsonContent, is_default !== undefined ? (is_default ? 1 : 0) : null, id]
    );

    res.json({ success: true, message: 'Cập nhật CV thành công' });
  } catch (error) {
    console.error('updateCV error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật CV' });
  }
};

// DELETE /api/candidates/cvs/:id
exports.deleteCV = async (req, res) => {
  try {
    const { id } = req.params;
    const candidateId = req.user.candidate_id;

    // Check CV existence and ownership first
    const [cvs] = await pool.query('SELECT * FROM cvs WHERE id = ?', [id]);
    if (cvs.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy CV cần xóa' });
    }

    const cv = cvs[0];
    if (cv.candidate_id !== candidateId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa CV của ứng viên khác' });
    }

    // Check if CV is currently used in applications
    const [apps] = await pool.query('SELECT id FROM applications WHERE cv_id = ?', [id]);
    if (apps.length > 0) {
      return res.status(400).json({ success: false, message: 'CV này đã được dùng để ứng tuyển, không thể xóa' });
    }

    await pool.query('DELETE FROM cvs WHERE id = ?', [id]);

    // Xóa luôn file vật lý trên đĩa nếu là file upload
    removeCvFile(cv.file_url);

    res.json({ success: true, message: 'Đã xóa CV thành công' });
  } catch (error) {
    console.error('deleteCV error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi xóa CV' });
  }
};

// PATCH /api/candidates/cvs/:id/default
exports.setDefaultCV = async (req, res) => {
  try {
    const { id } = req.params;
    const candidateId = req.user.candidate_id;

    await pool.query('UPDATE cvs SET is_default = 0 WHERE candidate_id = ?', [candidateId]);
    await pool.query('UPDATE cvs SET is_default = 1 WHERE id = ? AND candidate_id = ?', [id, candidateId]);

    res.json({ success: true, message: 'Đã đặt CV làm mặc định' });
  } catch (error) {
    console.error('setDefaultCV error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// POST /api/candidates/cvs/upload (Upload CV PDF/Word file)
// Xoá tệp CV trên đĩa (chỉ trong thư mục uploads/cvs); không có thì bỏ qua
function removeCvFile(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/cvs/')) return;
  const filePath = path.join(__dirname, '../uploads/cvs', path.basename(fileUrl));
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.error('Không thể xóa file CV vật lý:', err.message);
  }
}

// PUT /api/candidates/cvs/:id/file — thay tệp của CV tải lên.
// CV đã dùng ứng tuyển thì giữ nguyên cho các đơn đã nộp (doanh nghiệp xem đúng bản đã nhận)
// và tạo CV mới cùng tên; CV cũ đang mặc định thì CV mới thành mặc định.
exports.replaceCVFile = async (req, res) => {
  const newFileUrl = req.file ? `/uploads/cvs/${req.file.filename}` : null;
  const reject = (status, message) => {
    removeCvFile(newFileUrl);
    return res.status(status).json({ success: false, message });
  };
  try {
    if (!req.file) return reject(400, 'Vui lòng chọn tệp CV (PDF/Word) để thay');

    const [rows] = await pool.query('SELECT * FROM cvs WHERE id = ? AND candidate_id = ?', [req.params.id, req.user.candidate_id]);
    const cv = rows[0];
    if (!cv) return reject(404, 'Không tìm thấy CV hoặc không có quyền');
    if (cv.type !== 'uploaded') return reject(400, 'CV tạo trực tuyến không thay tệp được, hãy sửa nội dung trực tiếp');

    const [apps] = await pool.query('SELECT id FROM applications WHERE cv_id = ? LIMIT 1', [cv.id]);
    if (apps.length === 0) {
      await pool.query('UPDATE cvs SET file_url = ? WHERE id = ?', [newFileUrl, cv.id]);
      removeCvFile(cv.file_url);
      return res.json({
        success: true,
        message: 'Đã thay tệp CV',
        data: { id: cv.id, file_url: newFileUrl, created_new: false }
      });
    }

    const conn = await pool.getConnection();
    let newId;
    try {
      await conn.beginTransaction();
      if (cv.is_default) await conn.query('UPDATE cvs SET is_default = 0 WHERE candidate_id = ?', [cv.candidate_id]);
      const [result] = await conn.query(
        `INSERT INTO cvs (candidate_id, title, type, content, file_url, is_default)
         VALUES (?, ?, 'uploaded', NULL, ?, ?)`,
        [cv.candidate_id, cv.title, newFileUrl, cv.is_default ? 1 : 0]
      );
      newId = result.insertId;
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    res.status(201).json({
      success: true,
      message: 'CV này đã dùng để ứng tuyển nên được giữ nguyên cho các đơn đã nộp. Tệp mới được lưu thành một CV mới cùng tên.',
      data: { id: newId, file_url: newFileUrl, created_new: true }
    });
  } catch (error) {
    console.error('replaceCVFile error:', error);
    removeCvFile(newFileUrl);
    res.status(500).json({ success: false, message: 'Lỗi server khi thay tệp CV' });
  }
};

exports.uploadCVFile = async (req, res) => {
  try {
    const candidateId = req.user.candidate_id;
    if (!candidateId) {
      return res.status(403).json({ success: false, message: 'Chỉ ứng viên mới có thể tải lên CV' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn tệp CV (PDF/Word) để tải lên' });
    }

    const title = req.body.title || req.file.originalname.replace(/\.[^/.]+$/, '');
    const isDefault = req.body.is_default === '1' || req.body.is_default === 'true' || req.body.is_default === 1;
    const fileUrl = `/uploads/cvs/${req.file.filename}`;

    if (isDefault) {
      await pool.query('UPDATE cvs SET is_default = 0 WHERE candidate_id = ?', [candidateId]);
    }

    const [result] = await pool.query(
      `INSERT INTO cvs (candidate_id, title, type, content, file_url, is_default)
       VALUES (?, ?, 'uploaded', NULL, ?, ?)`,
      [candidateId, title, fileUrl, isDefault ? 1 : 0]
    );

    res.status(201).json({
      success: true,
      message: 'Tải lên tệp CV thành công!',
      data: {
        id: result.insertId,
        title,
        type: 'uploaded',
        file_url: fileUrl,
        is_default: isDefault ? 1 : 0
      }
    });
  } catch (error) {
    console.error('uploadCVFile error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tải lên CV' });
  }
};

// Xoá ảnh do người dùng tải lên (uploads/images); link ảnh ngoài thì bỏ qua.
// Ảnh dùng lại được thì không bao giờ xoá: seed_* (chung cho CSDL dev và test), real_* (gắn lại bằng npm run company-images),
// import_logo_* (logo nhập cùng tin tuyển dụng).
function removeImageFile(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/images/')) return;
  if (/^(seed_|real_|import_logo_)/.test(path.basename(imageUrl))) return;
  const filePath = path.join(__dirname, '../uploads/images', path.basename(imageUrl));
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.error('Không thể xóa ảnh cũ:', err.message);
  }
}

exports.removeImageFile = removeImageFile;

// POST /api/candidates/upload-avatar (sinh viên: ảnh đại diện, doanh nghiệp: logo)
// POST /api/companies/upload-logo (chỉ doanh nghiệp)
exports.uploadAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn tệp hình ảnh' });
    }

    const fileUrl = `/uploads/images/${req.file.filename}`;
    const target = {
      candidate: { table: 'candidates', column: 'avatar_url' },
      company: { table: 'companies', column: 'logo_url' }
    }[req.user.role];
    if (!target) {
      removeImageFile(fileUrl);
      return res.status(403).json({ success: false, message: 'Tài khoản này không có ảnh đại diện' });
    }

    const [[row]] = await pool.query(`SELECT ${target.column} AS url FROM ${target.table} WHERE user_id = ?`, [req.user.id]);
    await pool.query(`UPDATE ${target.table} SET ${target.column} = ? WHERE user_id = ?`, [fileUrl, req.user.id]);
    if (row?.url !== fileUrl) removeImageFile(row?.url);

    res.json({
      success: true,
      message: 'Cập nhật ảnh đại diện thành công!',
      data: { url: fileUrl }
    });
  } catch (error) {
    console.error('uploadAvatar error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi tải lên hình ảnh' });
  }
};

// GET /uploads/cvs/:filename (Protected file delivery with access control)
exports.serveCVFile = async (req, res) => {
  try {
    // Yêu cầu xác thực qua header Authorization (middleware authenticate đã gắn req.user)
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập để truy cập tệp CV' });
    }

    const filename = path.basename(req.params.filename); // Chống path traversal
    const targetUrl = `/uploads/cvs/${filename}`;
    const filePath = path.join(__dirname, '../uploads/cvs', filename);

    // 1. So khớp CHÍNH XÁC file_url trong CSDL (không dùng LIKE)
    const [cvRows] = await pool.query('SELECT * FROM cvs WHERE file_url = ?', [targetUrl]);
    if (cvRows.length === 0) {
      // File không có bản ghi CV trong DB (đã bị xóa hoặc không hợp lệ) -> trả 404 kể cả với admin!
      return res.status(404).json({ success: false, message: 'Không tìm thấy tệp CV trên hệ thống' });
    }

    // 2. Kiểm tra file vật lý trên đĩa
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Tệp CV không tồn tại trên máy chủ' });
    }

    const cv = cvRows[0];

    // 3. Phân quyền truy cập tệp CV:
    // - Quản trị viên luôn có quyền xem
    if (req.user.role === 'admin') {
      return res.sendFile(filePath);
    }

    // - Ứng viên sở hữu CV có quyền xem
    if (req.user.role === 'candidate' && req.user.candidate_id === cv.candidate_id) {
      return res.sendFile(filePath);
    }

    // - Doanh nghiệp chỉ có quyền xem nếu ứng viên đã nộp CV này vào một tin của doanh nghiệp
    if (req.user.role === 'company' && req.user.company_id) {
      const [appRows] = await pool.query(
        `SELECT 1 FROM applications a
         JOIN jobs j ON a.job_id = j.id
         WHERE a.cv_id = ? AND j.company_id = ?
         LIMIT 1`,
        [cv.id, req.user.company_id]
      );
      if (appRows.length > 0) {
        return res.sendFile(filePath);
      }
    }

    // Không thuộc các quyền trên -> từ chối
    return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập hoặc xem tệp CV này' });
  } catch (error) {
    console.error('serveCVFile error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi truy cập tệp CV' });
  }
};

