require('dotenv').config();
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is missing.');
  process.exit(1);
}

// Giải mã token và tải người dùng (kèm candidate_id / company_id).
// Dùng chung cho middleware HTTP và kết nối Socket.IO.
// @returns {Promise<{ user?: object, status?: number, message?: string }>}
async function resolveUserFromToken(token) {
  if (!token) return { status: 401, message: 'Yêu cầu đăng nhập' };

  let userId = null;
  try {
    userId = jwt.verify(token, JWT_SECRET).id;
  } catch {
    return { status: 401, message: 'Token không hợp lệ hoặc đã hết hạn' };
  }
  if (!userId) return { status: 401, message: 'Yêu cầu đăng nhập' };

  const [users] = await pool.query(
    `SELECT u.id, u.firebase_uid, u.email, u.role, u.status,
            c.id AS candidate_id, c.full_name AS candidate_name,
            comp.id AS company_id, comp.name AS company_name,
            l.id AS lecturer_id, l.full_name AS lecturer_name
     FROM users u
     LEFT JOIN candidates c ON u.id = c.user_id
     LEFT JOIN companies comp ON u.id = comp.user_id
     LEFT JOIN lecturers l ON u.id = l.user_id
     WHERE u.id = ?`,
    [userId]
  );
  if (users.length === 0) return { status: 401, message: 'Người dùng không tồn tại' };
  if (users[0].status === 'locked') return { status: 403, message: 'Tài khoản đã bị khóa' };
  return { user: users[0] };
}

// Middleware authenticate token
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const { user, status, message } = await resolveUserFromToken(token);
    if (!user) return res.status(status).json({ success: false, message });
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth Middleware Error:', error);
    res.status(500).json({ success: false, message: 'Lỗi xác thực hệ thống' });
  }
}

// Optional authenticate (attaches user if present, otherwise continues)
async function optionalAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }

    let userId = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        userId = decoded.id;
      } catch (e) {}
    }

    if (userId) {
      const [users] = await pool.query(
        `SELECT u.id, u.firebase_uid, u.email, u.role, u.status,
                c.id AS candidate_id, c.full_name AS candidate_name,
                comp.id AS company_id, comp.name AS company_name,
                l.id AS lecturer_id, l.full_name AS lecturer_name
         FROM users u
         LEFT JOIN candidates c ON u.id = c.user_id
         LEFT JOIN companies comp ON u.id = comp.user_id
         LEFT JOIN lecturers l ON u.id = l.user_id
         WHERE u.id = ?`,
        [userId]
      );
      if (users.length > 0 && users[0].status !== 'locked') {
        req.user = users[0];
      }
    }
    next();
  } catch (error) {
    next();
  }
}

// Role restriction
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện chức năng này' });
    }
    next();
  };
}

module.exports = {
  resolveUserFromToken,
  authenticate,
  optionalAuth,
  authorize,
  JWT_SECRET
};
