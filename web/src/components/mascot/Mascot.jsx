import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { MASCOT_SAY_EVENT } from '../../utils/mascot';
import OwlSvg from './OwlSvg';
import './Mascot.css';

const MAX_PUPIL = 4; // độ lệch tối đa của con ngươi (đơn vị viewBox)
const MULTI_CLICK_MS = 600; // bấm tiếp trong khoảng này thì tính là bấm liên tục
const JUMP_AFTER_CLICKS = 3;
const SPEECH_DELAY_MS = 1200; // chờ trang hiện xong rồi mới nói
const SPEECH_MS = 6000;
const HOVER_TEXT = 'Hỏi mình về việc làm nhé!';
const SAID_KEY = 'mascot:said';

// Mỗi câu (theo key) chỉ nói một lần mỗi phiên. sessionStorage có thể bị chặn nên bọc try/catch.
function alreadySaid(key) {
  try {
    return JSON.parse(sessionStorage.getItem(SAID_KEY) || '[]').includes(key);
  } catch {
    return false;
  }
}
function markSaid(key) {
  try {
    const list = JSON.parse(sessionStorage.getItem(SAID_KEY) || '[]');
    sessionStorage.setItem(SAID_KEY, JSON.stringify([...list, key]));
  } catch {
    /* bỏ qua: chỉ là nói lặp lại */
  }
}

// Câu nói theo trang; trang chi tiết tin tự gửi câu nhắc hạn qua mascotSay()
function routeSpeech(pathname, isCandidate) {
  if (pathname === '/') return { key: 'home', text: 'Chào bạn! Cần tìm việc hay thực tập cứ bấm vào mình nhé.' };
  if (pathname === '/jobs') return { key: 'jobs', text: 'Mẹo: lọc theo ngành và địa điểm để ra đúng tin hợp với bạn.' };
  if (pathname === '/candidate/cvs' && isCandidate) {
    return { key: 'cvs', text: 'Muốn mình đọc CV và gợi ý tin hợp không? Bấm vào mình nhé!' };
  }
  return null;
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Cú linh vật ở góc dưới phải, thay nút mở trợ lý.
 * Mắt nhìn theo chuột; tự nháy mắt; rê chuột thì vẫy cánh và chào;
 * bấm để mở/đóng trợ lý, bấm nhanh 3 lần thì nhảy và xoay mũ.
 */
export default function Mascot({ chatOpen, onToggle }) {
  const { pathname } = useLocation();
  const { isCandidate } = useAuth();
  const buttonRef = useRef(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [speech, setSpeech] = useState(null); // { text, path }: chỉ hiện trên trang đã nói
  const pathRef = useRef(pathname);
  const clickRef = useRef({ last: 0, streak: 0 });
  const chatOpenRef = useRef(chatOpen);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    pathRef.current = pathname;
  }, [chatOpen, pathname]);

  // ---- Mắt nhìn theo chuột (gộp mọi lần di chuột trong một khung hình) ----
  useEffect(() => {
    let frame = 0;
    let target = null;
    const update = () => {
      frame = 0;
      const el = buttonRef.current;
      if (!el || !target) return;
      const box = el.getBoundingClientRect();
      // Tâm hai mắt nằm khoảng 50% bề ngang, 50% chiều cao của cú
      const dx = target.x - (box.left + box.width / 2);
      const dy = target.y - (box.top + box.height * 0.5);
      const dist = Math.hypot(dx, dy) || 1;
      const reach = Math.min(MAX_PUPIL, dist / 40);
      setPupil({ x: (dx / dist) * reach, y: (dy / dist) * reach });
    };
    const onMove = (e) => {
      target = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(update);
    };
    // pointermove cho chuột, pointerdown để màn cảm ứng nhìn về chỗ vừa chạm
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // ---- Nháy mắt ngẫu nhiên 3–6 giây/lần ----
  useEffect(() => {
    let timer;
    const schedule = () => {
      timer = setTimeout(() => {
        setBlinking(true);
        timer = setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 160);
      }, 3000 + Math.random() * 3000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // ---- Câu nói ----
  const say = useCallback((item) => {
    if (!item || chatOpenRef.current || alreadySaid(item.key)) return;
    markSaid(item.key);
    setSpeech({ text: item.text, path: pathRef.current });
  }, []);

  useEffect(() => {
    if (!speech) return undefined;
    const timer = setTimeout(() => setSpeech(null), SPEECH_MS);
    return () => clearTimeout(timer);
  }, [speech]);

  useEffect(() => {
    const item = routeSpeech(pathname, isCandidate);
    if (!item) return undefined;
    const timer = setTimeout(() => say(item), SPEECH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pathname, isCandidate, say]);

  useEffect(() => {
    const onSay = (e) => say(e.detail);
    window.addEventListener(MASCOT_SAY_EVENT, onSay);
    return () => window.removeEventListener(MASCOT_SAY_EVENT, onSay);
  }, [say]);

  // ---- Bấm: lần đầu mở/đóng trợ lý; bấm liên tục thì chỉ đếm, đủ 3 lần thì nhảy ----
  const handleClick = () => {
    const now = Date.now();
    const click = clickRef.current;
    if (now - click.last < MULTI_CLICK_MS) {
      click.streak += 1;
      if (click.streak === JUMP_AFTER_CLICKS && !prefersReducedMotion()) setJumping(true);
    } else {
      click.streak = 1;
      setSpeech(null);
      onToggle();
    }
    click.last = now;
  };

  // Rê chuột (chỉ chuột thật, không tính chạm) thì vẫy cánh và chào
  const handlePointerEnter = (e) => {
    if (e.pointerType === 'mouse') setHovering(true);
  };

  // Khung chat đang mở thì cú im lặng
  const pageSpeech = speech?.path === pathname ? speech.text : null;
  const bubble = chatOpen ? null : pageSpeech || (hovering ? HOVER_TEXT : null);
  const classes = [
    'mascot',
    blinking && 'is-blinking',
    hovering && 'is-waving',
    jumping && 'is-jumping',
    chatOpen && 'is-chat-open'
  ].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <p className={`mascot__bubble${bubble ? ' is-visible' : ''}`} aria-live="polite">
        {bubble}
      </p>
      <button
        ref={buttonRef}
        type="button"
        className="mascot__button"
        onClick={handleClick}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={() => setHovering(false)}
        onAnimationEnd={(e) => {
          if (e.animationName === 'mascot-jump') setJumping(false);
        }}
        aria-label={chatOpen ? 'Đóng trợ lý tìm việc' : 'Mở trợ lý tìm việc'}
        aria-expanded={chatOpen}
      >
        <OwlSvg pupilOffset={pupil} />
      </button>
    </div>
  );
}
