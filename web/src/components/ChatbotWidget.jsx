import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button, Input } from 'antd';
import { CloseOutlined, EditOutlined, EnvironmentOutlined, PlusOutlined, SendOutlined, WalletOutlined } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Mascot from './mascot/Mascot';
import OwlSvg from './mascot/OwlSvg';
import './ChatbotWidget.css';

// Server nhận tối đa 20 tin mỗi lần gọi
const MAX_HISTORY = 20;

const SUGGESTIONS = ['Tìm thực tập React ở Hà Nội', 'Việc bán thời gian lương từ 5 triệu', 'Có tin tuyển Tester nào không?'];
// Sinh viên đăng nhập: AI đọc CV mặc định rồi gợi ý tin hợp
const REVIEW_PROMPT = 'Đánh giá hồ sơ của tôi và gợi ý tin phù hợp';

const jobTypeLabels = {
  internship: 'Thực tập',
  full_time: 'Toàn thời gian',
  part_time: 'Bán thời gian'
};

function formatSalary(job) {
  if (job.salary_negotiable || (!job.salary_min && !job.salary_max)) return 'Thỏa thuận';
  const toMillion = (v) => (v / 1000000).toLocaleString();
  if (job.salary_min && job.salary_max) return `${toMillion(job.salary_min)} - ${toMillion(job.salary_max)} triệu`;
  return job.salary_min ? `Từ ${toMillion(job.salary_min)} triệu` : `Tới ${toMillion(job.salary_max)} triệu`;
}

function ChatJobCard({ job, onOpen }) {
  return (
    <button type="button" className="chatbot__job" onClick={() => onOpen(job.id)}>
      <strong className="chatbot__job-title">{job.title}</strong>
      <span className="chatbot__job-company">{job.company_name}</span>
      <span className="chatbot__job-meta">
        <span className="chatbot__chip">{jobTypeLabels[job.job_type] || job.job_type}</span>
        <span><EnvironmentOutlined /> {job.location}</span>
        <span><WalletOutlined /> {formatSalary(job)}</span>
      </span>
    </button>
  );
}

// Sau khi đánh giá hồ sơ: mở thẳng hộp sửa CV vừa đọc, chưa có CV thì mở trang tạo CV
function ReviewCvAction({ cv, onNavigate }) {
  if (cv) {
    return (
      <button type="button" className="chatbot__cv-action" onClick={() => onNavigate(`/candidate/cvs?edit=${cv.id}`)}>
        <EditOutlined /> Sửa CV này
        <span className="chatbot__cv-action-name">{cv.title}</span>
      </button>
    );
  }
  return (
    <button type="button" className="chatbot__cv-action" onClick={() => onNavigate('/candidate/cvs')}>
      <PlusOutlined /> Tạo CV
    </button>
  );
}

function MessageBubble({ message, onOpenJob, onNavigate }) {
  const isUser = message.role === 'user';
  return (
    <div className={`chatbot__row${isUser ? ' is-user' : ''}`}>
      <div className="chatbot__row-inner">
        <div className={`chatbot__bubble${message.error ? ' is-error' : isUser ? ' is-user' : ''}`}>
          {message.text}
        </div>
        {message.jobs?.map((job) => (
          <ChatJobCard key={job.id} job={job} onOpen={onOpenJob} />
        ))}
        {message.review_cv !== undefined && <ReviewCvAction cv={message.review_cv} onNavigate={onNavigate} />}
      </div>
    </div>
  );
}

export default function ChatbotWidget() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isCandidate } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  async function send(text) {
    const content = text.trim();
    if (!content || sending) return;

    const next = [...messages, { role: 'user', text: content }];
    setMessages(next);
    setInput('');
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

  function openJob(id) {
    navigate(`/jobs/${id}`);
  }

  // Trang tin nhắn đã có ô soạn ở góc dưới; ẩn cú và trợ lý để không che nút Gửi
  if (pathname.endsWith('/messages')) return null;

  // Cú luôn đứng ở góc; khung chat mở phía trên cú, bấm cú lần nữa để đóng
  const mascot = <Mascot chatOpen={open} onToggle={() => setOpen((v) => !v)} />;
  if (!open) return mascot;

  return (
    <>
    {mascot}
    <div className="chatbot" role="dialog" aria-label="Trợ lý tìm việc">
      <div className="chatbot__head">
        <OwlSvg className="chatbot__head-icon" />
        <span className="chatbot__head-title display">Trợ lý tìm việc</span>
        <Button type="text" size="small" icon={<CloseOutlined />} onClick={() => setOpen(false)} aria-label="Đóng" />
      </div>

      <div ref={listRef} className="chatbot__list">
        <MessageBubble
          message={{
            role: 'model',
            text: isCandidate
              ? 'Chào bạn! Mình giúp bạn tìm việc làm, thực tập trên hệ thống, hoặc đọc CV mặc định của bạn để gợi ý tin hợp nhất.'
              : 'Chào bạn! Mình giúp bạn tìm việc làm, thực tập trên hệ thống. Bạn muốn tìm vị trí gì, ở đâu?'
          }}
          onOpenJob={openJob}
        />
        {messages.length === 0 && (
          <div className="chatbot__suggestions">
            {isCandidate && (
              <button type="button" className="chatbot__suggestion is-primary" onClick={() => send(REVIEW_PROMPT)}>
                Đánh giá hồ sơ của tôi
              </button>
            )}
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="chatbot__suggestion" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble key={i} message={m} onOpenJob={openJob} onNavigate={navigate} />
        ))}
        {sending && <p className="chatbot__pending">Đang tìm...</p>}
      </div>

      <div className="chatbot__input">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPressEnter={() => send(input)}
          placeholder="Nhập câu hỏi..."
          maxLength={1000}
          disabled={sending}
        />
        <Button type="primary" icon={<SendOutlined />} onClick={() => send(input)} loading={sending} aria-label="Gửi" />
      </div>
    </div>
    </>
  );
}
