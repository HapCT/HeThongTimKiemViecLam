// Nhắn tin giữa sinh viên và doanh nghiệp. Mỗi đơn ứng tuyển có đúng một cuộc trò chuyện,
// chỉ hai người tham gia (sinh viên nộp đơn và tài khoản doanh nghiệp sở hữu tin) đọc/ghi được.
const { pool } = require('../config/db');
const { emitToUser } = require('../services/realtime');

const MESSAGE_PAGE_SIZE = 30;

// Thông tin hiển thị một cuộc trò chuyện, nhìn từ phía người dùng `meId`
const conversationSelect = (meParam) => `
  SELECT cv.id, cv.application_id, cv.candidate_user_id, cv.company_user_id, cv.last_message_at, cv.created_at,
         a.status AS application_status,
         j.id AS job_id, j.title AS job_title,
         comp.name AS company_name, comp.logo_url AS company_logo,
         cand.full_name AS candidate_name, cand.avatar_url AS candidate_avatar,
         (SELECT m.body FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.id DESC LIMIT 1) AS last_message,
         (SELECT m.sender_id FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.id DESC LIMIT 1) AS last_sender_id,
         (SELECT COUNT(*) FROM messages m
            WHERE m.conversation_id = cv.id AND m.sender_id <> ${meParam} AND m.read_at IS NULL) AS unread_count
  FROM conversations cv
  JOIN applications a ON a.id = cv.application_id
  JOIN jobs j ON j.id = a.job_id
  JOIN companies comp ON comp.id = j.company_id
  JOIN candidates cand ON cand.id = a.candidate_id`;

function shape(row, meId) {
  const iAmCandidate = row.candidate_user_id === meId;
  return {
    id: row.id,
    application_id: row.application_id,
    application_status: row.application_status,
    job_id: row.job_id,
    job_title: row.job_title,
    other_user_id: iAmCandidate ? row.company_user_id : row.candidate_user_id,
    other_name: iAmCandidate ? row.company_name : row.candidate_name,
    other_avatar: iAmCandidate ? row.company_logo : row.candidate_avatar,
    other_role: iAmCandidate ? 'company' : 'candidate',
    last_message: row.last_message,
    last_message_mine: row.last_sender_id === meId,
    last_message_at: row.last_message_at,
    unread_count: Number(row.unread_count || 0),
    created_at: row.created_at
  };
}

async function loadConversation(id, meId) {
  const [rows] = await pool.query(`${conversationSelect('?')} WHERE cv.id = ?`, [meId, id]);
  return rows[0] || null;
}

// Trả cuộc trò chuyện nếu người dùng là một trong hai bên; ngược lại gửi 404/403 và trả null
async function requireParticipant(req, res) {
  const conv = await loadConversation(req.params.id, req.user.id);
  if (!conv) {
    res.status(404).json({ success: false, message: 'Không tìm thấy cuộc trò chuyện' });
    return null;
  }
  if (conv.candidate_user_id !== req.user.id && conv.company_user_id !== req.user.id) {
    res.status(403).json({ success: false, message: 'Bạn không tham gia cuộc trò chuyện này' });
    return null;
  }
  return conv;
}

// POST /api/conversations  { application_id } — mở (hoặc tạo) cuộc trò chuyện của một đơn
exports.startConversation = async (req, res) => {
  try {
    const { application_id: applicationId } = req.body;
    const [[app]] = await pool.query(
      `SELECT a.id, cand.user_id AS candidate_user_id, comp.user_id AS company_user_id
       FROM applications a
       JOIN candidates cand ON cand.id = a.candidate_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies comp ON comp.id = j.company_id
       WHERE a.id = ?`,
      [applicationId]
    );
    if (!app) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ ứng tuyển' });
    if (app.candidate_user_id !== req.user.id && app.company_user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Chỉ sinh viên nộp đơn và doanh nghiệp nhận đơn mới nhắn tin được' });
    }

    // UNIQUE(application_id) đảm bảo hai bên bấm cùng lúc vẫn chỉ có một cuộc trò chuyện
    await pool.query(
      `INSERT IGNORE INTO conversations (application_id, candidate_user_id, company_user_id)
       VALUES (?, ?, ?)`,
      [app.id, app.candidate_user_id, app.company_user_id]
    );
    const [[row]] = await pool.query(`${conversationSelect('?')} WHERE cv.application_id = ?`, [req.user.id, app.id]);
    res.json({ success: true, data: shape(row, req.user.id) });
  } catch (err) {
    console.error('startConversation error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi mở cuộc trò chuyện' });
  }
};

// GET /api/conversations — các cuộc trò chuyện của tôi, mới nhất trước
exports.listConversations = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${conversationSelect('?')}
       WHERE cv.candidate_user_id = ? OR cv.company_user_id = ?
       ORDER BY COALESCE(cv.last_message_at, cv.created_at) DESC
       LIMIT 100`,
      [req.user.id, req.user.id, req.user.id]
    );
    res.json({ success: true, data: rows.map((r) => shape(r, req.user.id)) });
  } catch (err) {
    console.error('listConversations error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/conversations/unread-count — tổng tin chưa đọc (số trên Navbar)
exports.unreadCount = async (req, res) => {
  try {
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM messages m JOIN conversations cv ON cv.id = m.conversation_id
       WHERE (cv.candidate_user_id = ? OR cv.company_user_id = ?)
         AND m.sender_id <> ? AND m.read_at IS NULL`,
      [req.user.id, req.user.id, req.user.id]
    );
    res.json({ success: true, data: { total: Number(total) } });
  } catch (err) {
    console.error('unreadCount error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/conversations/:id — một cuộc trò chuyện (đầu khung chat)
exports.getConversation = async (req, res) => {
  try {
    const conv = await requireParticipant(req, res);
    if (!conv) return;
    res.json({ success: true, data: shape(conv, req.user.id) });
  } catch (err) {
    console.error('getConversation error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/conversations/:id/messages?before=<id> — 30 tin trước mốc, trả theo thứ tự cũ → mới
exports.getMessages = async (req, res) => {
  try {
    const conv = await requireParticipant(req, res);
    if (!conv) return;
    const before = Number.parseInt(req.query.before, 10);
    const params = [conv.id];
    let beforeSql = '';
    if (Number.isInteger(before) && before > 0) {
      beforeSql = 'AND id < ?';
      params.push(before);
    }
    const [rows] = await pool.query(
      `SELECT id, conversation_id, sender_id, body, created_at, read_at
       FROM messages WHERE conversation_id = ? ${beforeSql}
       ORDER BY id DESC LIMIT ?`,
      [...params, MESSAGE_PAGE_SIZE + 1]
    );
    const hasMore = rows.length > MESSAGE_PAGE_SIZE;
    res.json({ success: true, data: rows.slice(0, MESSAGE_PAGE_SIZE).reverse(), meta: { has_more: hasMore } });
  } catch (err) {
    console.error('getMessages error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// POST /api/conversations/:id/messages { body } — lưu tin rồi đẩy tới cả hai bên
exports.sendMessage = async (req, res) => {
  try {
    const conv = await requireParticipant(req, res);
    if (!conv) return;
    const [result] = await pool.query(
      'INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)',
      [conv.id, req.user.id, req.body.body]
    );
    await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [conv.id]);
    const [[message]] = await pool.query(
      'SELECT id, conversation_id, sender_id, body, created_at, read_at FROM messages WHERE id = ?',
      [result.insertId]
    );

    // Cả người gửi (các tab khác) và người nhận đều nhận sự kiện
    const payload = { conversation_id: conv.id, message };
    emitToUser(conv.candidate_user_id, 'message:new', payload);
    emitToUser(conv.company_user_id, 'message:new', payload);
    res.status(201).json({ success: true, data: message });
  } catch (err) {
    console.error('sendMessage error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi gửi tin nhắn' });
  }
};

// POST /api/conversations/:id/read — đánh dấu đã đọc mọi tin của bên kia
exports.markRead = async (req, res) => {
  try {
    const conv = await requireParticipant(req, res);
    if (!conv) return;
    const [result] = await pool.query(
      `UPDATE messages SET read_at = NOW()
       WHERE conversation_id = ? AND sender_id <> ? AND read_at IS NULL`,
      [conv.id, req.user.id]
    );
    if (result.affectedRows > 0) {
      const payload = { conversation_id: conv.id, reader_id: req.user.id };
      emitToUser(conv.candidate_user_id, 'conversation:read', payload);
      emitToUser(conv.company_user_id, 'conversation:read', payload);
    }
    res.json({ success: true, data: { marked: result.affectedRows } });
  } catch (err) {
    console.error('markRead error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};
