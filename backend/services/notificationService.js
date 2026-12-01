// Tạo thông báo: lưu DB rồi đẩy ngay tới người nhận qua Socket.IO (chuông cập nhật tức thì).
const { pool } = require('../config/db');
const { emitToUser } = require('./realtime');

async function notify({ userId, senderId = null, title, body = null, type = 'system', refId = null }, db = pool) {
  // refId có thể đến từ req.params (chuỗi); lưu và gửi đi luôn dạng số cho thống nhất
  refId = refId === null || refId === undefined ? null : Number(refId);
  const [result] = await db.query(
    `INSERT INTO notifications (user_id, sender_id, title, body, type, ref_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, senderId, title, body, type, refId]
  );
  emitToUser(userId, 'notification:new', {
    id: result.insertId, user_id: userId, sender_id: senderId, title, body, type, ref_id: refId, is_read: 0,
    created_at: new Date().toISOString()
  });
  return result.insertId;
}

module.exports = { notify };
