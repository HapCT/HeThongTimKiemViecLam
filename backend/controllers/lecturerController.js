const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

// GET /api/admin/lecturers — kèm số sinh viên đang nhận (kỳ chờ xác nhận hoặc đang diễn ra)
exports.list = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT l.id, l.full_name, l.department, l.phone, u.email, u.status,
              (SELECT COUNT(*) FROM internships i WHERE i.lecturer_id = l.id AND i.status IN ('pending','active')) AS student_count
       FROM lecturers l JOIN users u ON u.id = l.user_id
       ORDER BY l.full_name, l.id`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('listLecturers error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// POST /api/admin/lecturers — Khoa tạo tài khoản giảng viên (trang đăng ký công khai không cho vai trò này)
exports.create = async (req, res) => {
  const { email, password, full_name, department, phone } = req.body;
  let conn;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [user] = await conn.query(
      "INSERT INTO users (firebase_uid, email, password, role, status) VALUES (?, ?, ?, 'lecturer', 'active')",
      [`uid_${crypto.randomUUID()}`, email, hashedPassword]
    );
    const [lecturer] = await conn.query(
      'INSERT INTO lecturers (user_id, full_name, department, phone) VALUES (?, ?, ?, ?)',
      [user.insertId, full_name, department || null, phone || null]
    );
    await conn.commit();
    res.status(201).json({ success: true, message: 'Đã tạo tài khoản giảng viên', data: { id: lecturer.insertId } });
  } catch (error) {
    if (conn) await conn.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Email này đã có tài khoản' });
    console.error('createLecturer error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  } finally {
    if (conn) conn.release();
  }
};
