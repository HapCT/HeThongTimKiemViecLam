import { Suspense, lazy, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api/client';
import Mascot from './mascot/Mascot';
import LoadBoundary, { PartFailed } from './LoadBoundary';

const ChatPanel = lazy(() => import('./ChatPanel'));

// Server nhận tối đa 20 tin mỗi lần gọi
const MAX_HISTORY = 20;

export default function ChatbotWidget() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);

  async function send(content) {
    const next = [...messages, { role: 'user', text: content }];
    setMessages(next);
    setSending(true);
    try {
      // Tin báo lỗi chỉ để hiển thị, không gửi lại cho bot
      const history = next.filter((m) => !m.error).slice(-MAX_HISTORY).map(({ role, text: t }) => ({ role, text: t }));
      const res = await api.post('/chatbot', { messages: history }, { timeout: 70000 });
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: res.data.reply, jobs: res.data.jobs, review_cv: res.data.review_cv }
      ]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'model', text: err.message, error: true }]);
    } finally {
      setSending(false);
    }
  }

  // Trang tin nhắn đã có ô soạn ở góc dưới; ẩn cú và trợ lý để không che nút Gửi
  if (pathname.endsWith('/messages')) return null;

  // Cú luôn đứng ở góc; khung chat mở phía trên cú, bấm cú lần nữa để đóng
  return (
    <>
      <Mascot chatOpen={open} onToggle={() => setOpen((v) => !v)} />
      {open && (
        <LoadBoundary fallback={<PartFailed onClose={() => setOpen(false)} />}>
          <Suspense fallback={null}>
            <ChatPanel messages={messages} sending={sending} onSend={send} onClose={() => setOpen(false)} />
          </Suspense>
        </LoadBoundary>
      )}
    </>
  );
}
