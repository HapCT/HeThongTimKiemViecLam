// Socket.IO: chỉ dùng để máy chủ đẩy sự kiện xuống trình duyệt (tin nhắn mới, đã đọc, thông báo).
// Mọi thao tác ghi (gửi tin, đánh dấu đã đọc) đi qua REST để kiểm quyền và lưu DB trước.
// Mỗi kết nối tự vào phòng `user:<id>` của chính người dùng; client không tự chọn phòng.
const { Server } = require('socket.io');
const { resolveUserFromToken } = require('../middlewares/auth');

let io = null;

function initRealtime(httpServer, allowedOrigins) {
  io = new Server(httpServer, {
    cors: { origin: allowedOrigins, credentials: true }
  });

  io.use(async (socket, next) => {
    try {
      const { user, message } = await resolveUserFromToken(socket.handshake.auth?.token);
      if (!user) return next(new Error(message));
      socket.data.user = user;
      next();
    } catch (err) {
      console.error('Socket auth error:', err);
      next(new Error('Lỗi xác thực hệ thống'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`);
  });

  return io;
}

// Gửi sự kiện tới mọi tab đang mở của một người dùng; server chưa bật socket (vd. script) thì bỏ qua
function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initRealtime, emitToUser };
