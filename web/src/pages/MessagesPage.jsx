import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Input, Skeleton, message as toast } from 'antd';
import { ArrowLeftOutlined, SendOutlined } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import StatusTag from '../components/ui/StatusTag';
import CompanyMark from '../components/ui/CompanyMark';
import './MessagesPage.css';

const timeText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

// Gộp tin theo id (tin từ phản hồi REST và từ socket có thể trùng nhau)
const mergeMessages = (list, incoming) => {
  const map = new Map(list.map((m) => [m.id, m]));
  incoming.forEach((m) => map.set(m.id, { ...map.get(m.id), ...m }));
  return [...map.values()].sort((a, b) => a.id - b.id);
};

export default function MessagesPage() {
  const { user, isCompany } = useAuth();
  const { socket, refreshUnread, notificationTick } = useRealtime();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeId = Number(searchParams.get('c')) || null;

  const [conversations, setConversations] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const stickToBottom = useRef(true);
  const activeIdRef = useRef(activeId);
  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);

  const active = useMemo(() => conversations?.find((c) => c.id === activeId) || null, [conversations, activeId]);
  const basePath = isCompany ? '/company/messages' : '/candidate/messages';
  const applicationsLink = isCompany ? '/company/applicants' : '/candidate/applications';

  const markRead = useCallback(async (id) => {
    try {
      await api.post(`/conversations/${id}/read`);
      setConversations((list) => list?.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)));
      refreshUnread();
    } catch {
      // bỏ qua: lần mở sau sẽ đánh dấu lại
    }
  }, [refreshUnread]);

  // Danh sách cuộc trò chuyện; tải lại khi có thông báo mới (vd. doanh nghiệp đổi trạng thái hồ sơ)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/conversations');
        if (!cancelled) setConversations(res?.data || []);
      } catch (err) {
        if (!cancelled) {
          setConversations((list) => list || []);
          toast.error(err.message);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [notificationTick]);

  // Mở một cuộc trò chuyện: tải 30 tin gần nhất rồi đánh dấu đã đọc
  useEffect(() => {
    if (!activeId) return undefined;
    let cancelled = false;
    (async () => {
      setLoadingThread(true);
      setMessages([]);
      try {
        const res = await api.get(`/conversations/${activeId}/messages`);
        if (cancelled) return;
        setMessages(res?.data || []);
        setHasMore(Boolean(res?.meta?.has_more));
        stickToBottom.current = true;
        markRead(activeId);
      } catch (err) {
        if (!cancelled) toast.error(err.message);
      } finally {
        if (!cancelled) setLoadingThread(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeId, markRead]);

  // Sự kiện thời gian thực
  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = ({ conversation_id: convId, message }) => {
      const mine = message.sender_id === user?.id;
      if (convId === activeIdRef.current) {
        stickToBottom.current = true;
        setMessages((list) => mergeMessages(list, [message]));
        if (!mine) markRead(convId);
      }
      setConversations((list) => {
        if (!list) return list;
        const found = list.find((c) => c.id === convId);
        if (!found) {
          // Cuộc trò chuyện mới do bên kia mở: tải lại danh sách
          api.get('/conversations').then((res) => setConversations(res?.data || [])).catch(() => {});
          return list;
        }
        const updated = {
          ...found,
          last_message: message.body,
          last_message_mine: mine,
          last_message_at: message.created_at,
          unread_count: !mine && convId !== activeIdRef.current ? found.unread_count + 1 : found.unread_count
        };
        return [updated, ...list.filter((c) => c.id !== convId)];
      });
    };
    const onRead = ({ conversation_id: convId, reader_id: readerId }) => {
      if (convId !== activeIdRef.current || readerId === user?.id) return;
      const now = new Date().toISOString();
      setMessages((list) => list.map((m) => (m.sender_id === user?.id && !m.read_at ? { ...m, read_at: now } : m)));
    };
    socket.on('message:new', onMessage);
    socket.on('conversation:read', onRead);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('conversation:read', onRead);
    };
  }, [socket, user?.id, markRead]);

  // Tự cuộn xuống cuối khi có tin mới (trừ khi đang xem tin cũ phía trên)
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const loadOlder = async () => {
    if (!messages.length) return;
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight || 0;
    try {
      const res = await api.get(`/conversations/${activeId}/messages?before=${messages[0].id}`);
      stickToBottom.current = false;
      setMessages((list) => mergeMessages(list, res?.data || []));
      setHasMore(Boolean(res?.meta?.has_more));
      // Giữ nguyên vị trí đang đọc sau khi chèn tin cũ lên trên
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevHeight; });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || !activeId) return;
    setSending(true);
    try {
      const res = await api.post(`/conversations/${activeId}/messages`, { body });
      stickToBottom.current = true;
      setMessages((list) => mergeMessages(list, [res.data]));
      setDraft('');
    } catch (err) {
      toast.error(err.message || 'Chưa gửi được tin nhắn. Thử lại.');
    } finally {
      setSending(false);
    }
  };

  const lastMineId = [...messages].reverse().find((m) => m.sender_id === user?.id)?.id;

  return (
    <div className={isCompany ? '' : 'page'}>
      <div className="app-container">
        <PageHeader
          title="Tin nhắn"
          description={isCompany
            ? 'Trao đổi với sinh viên đã nộp hồ sơ vào tin của bạn.'
            : 'Trao đổi với doanh nghiệp về các hồ sơ bạn đã nộp.'}
        />

        {conversations === null ? (
          <Skeleton active paragraph={{ rows: 6 }} />
        ) : conversations.length === 0 ? (
          <EmptyState
            title="Chưa có cuộc trò chuyện nào"
            description={isCompany
              ? 'Mở danh sách hồ sơ ứng tuyển và bấm "Nhắn tin" ở hồ sơ bạn muốn trao đổi.'
              : 'Mở danh sách hồ sơ đã nộp và bấm "Nhắn tin" để hỏi doanh nghiệp.'}
            action={<Link to={applicationsLink}><Button type="primary">Mở danh sách hồ sơ</Button></Link>}
          />
        ) : (
          <div className={`chat${activeId ? ' has-active' : ''}`}>
            <aside className="chat__list" aria-label="Danh sách cuộc trò chuyện">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chat__item${c.id === activeId ? ' is-active' : ''}${c.unread_count ? ' is-unread' : ''}`}
                  onClick={() => setSearchParams({ c: String(c.id) })}
                >
                  <CompanyMark name={c.other_name} logoUrl={c.other_avatar} size={40} />
                  <span className="chat__item-text">
                    <span className="chat__item-top">
                      <strong>{c.other_name}</strong>
                      <time>{timeText(c.last_message_at || c.created_at)}</time>
                    </span>
                    <span className="chat__item-job">{c.job_title}</span>
                    <span className="chat__item-last">
                      {c.last_message ? `${c.last_message_mine ? 'Bạn: ' : ''}${c.last_message}` : 'Chưa có tin nhắn'}
                    </span>
                  </span>
                  {c.unread_count > 0 && <span className="chat__badge" aria-label={`${c.unread_count} tin chưa đọc`}>{c.unread_count}</span>}
                </button>
              ))}
            </aside>

            <section className="chat__thread" aria-label="Cuộc trò chuyện">
              {!active ? (
                <div className="chat__placeholder">Chọn một cuộc trò chuyện ở bên trái.</div>
              ) : (
                <>
                  <header className="chat__head">
                    <Link to={basePath} className="chat__back" aria-label="Quay lại danh sách">
                      <ArrowLeftOutlined />
                    </Link>
                    <div className="chat__head-text">
                      <strong>{active.other_name}</strong>
                      <Link to={`/jobs/${active.job_id}`}>{active.job_title}</Link>
                    </div>
                    <StatusTag kind="application" status={active.application_status} />
                  </header>

                  <div className="chat__messages" ref={scrollRef}>
                    {hasMore && (
                      <button type="button" className="chat__older" onClick={loadOlder}>Xem tin cũ hơn</button>
                    )}
                    {loadingThread ? (
                      <Skeleton active paragraph={{ rows: 4 }} title={false} />
                    ) : messages.length === 0 ? (
                      <p className="chat__placeholder">Gửi tin đầu tiên để bắt đầu trao đổi.</p>
                    ) : (
                      messages.map((m) => {
                        const mine = m.sender_id === user?.id;
                        return (
                          <div key={m.id} className={`chat__msg${mine ? ' is-mine' : ''}`}>
                            <p className="chat__bubble">{m.body}</p>
                            <span className="chat__meta">
                              {timeText(m.created_at)}
                              {mine && m.id === lastMineId && <span className="chat__seen">{m.read_at ? 'Đã xem' : 'Đã gửi'}</span>}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form className="chat__composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
                    <Input.TextArea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          send();
                        }
                      }}
                      placeholder="Nhập tin nhắn. Enter để gửi, Shift + Enter để xuống dòng"
                      autoSize={{ minRows: 1, maxRows: 5 }}
                      maxLength={2000}
                      aria-label="Nội dung tin nhắn"
                    />
                    <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={sending} disabled={!draft.trim()}>
                      Gửi
                    </Button>
                  </form>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
