import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';

// Một kết nối Socket.IO cho cả ứng dụng khi đã đăng nhập (sinh viên / doanh nghiệp / admin).
// Máy chủ chỉ đẩy sự kiện xuống: message:new, conversation:read, notification:new.
const RealtimeContext = createContext(null);

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [notificationTick, setNotificationTick] = useState(0);
  const canChat = user?.role === 'candidate' || user?.role === 'company';
  const userRef = useRef(user);
  useEffect(() => { userRef.current = user; }, [user]);

  const refreshUnread = useCallback(async () => {
    if (!canChat) return;
    try {
      const res = await api.get('/conversations/unread-count');
      setUnreadMessages(res?.data?.total || 0);
    } catch {
      // Không chặn giao diện nếu lỗi mạng; lần sự kiện sau sẽ đếm lại
    }
  }, [canChat]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!user || !token) return undefined;

    let s;
    let cancelled = false;
    // Khách chưa đăng nhập không cần Socket.IO nên chỉ tải khi có phiên
    import('socket.io-client').then(({ io }) => {
      if (cancelled) return;
      // Cùng origin: Vite chuyển /socket.io sang backend (vite.config.js)
      s = io({ auth: { token }, transports: ['websocket', 'polling'] });
      // Đưa socket ra ngoài khi đã kết nối; các trang gắn listener theo socket này
      // Mỗi lần (tái) kết nối thì đếm lại tin chưa đọc, phòng sự kiện bị lỡ khi mất mạng
      s.on('connect', () => { setConnected(true); setSocket(s); refreshUnread(); });
      s.on('disconnect', () => setConnected(false));
      s.on('message:new', ({ message }) => {
        if (message.sender_id !== userRef.current?.id) refreshUnread();
      });
      s.on('conversation:read', () => refreshUnread());
      s.on('notification:new', () => setNotificationTick((t) => t + 1));
    }).catch(() => {}); // Không tải được thì vẫn dùng web bình thường, chỉ mất cập nhật tức thì

    return () => {
      cancelled = true;
      s?.close();
      setSocket(null);
      setConnected(false);
      setUnreadMessages(0);
    };
  }, [user?.id, refreshUnread]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <RealtimeContext.Provider value={{ socket, connected, unreadMessages, refreshUnread, notificationTick }}>
      {children}
    </RealtimeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useRealtime = () => useContext(RealtimeContext);
