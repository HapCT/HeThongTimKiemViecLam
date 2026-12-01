// Nhắn tin thời gian thực: REST + Socket.IO thật trên server test.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { request, login, BASE_URL } = require('./helpers');

const SOCKET_URL = BASE_URL.replace(/\/api\/?$/, '');
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const stamp = Date.now();

function connect(token) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => { socket.close(); reject(err); });
  });
}

// Chờ một sự kiện thoả điều kiện; hết giờ thì báo lỗi
function waitFor(socket, event, predicate = () => true, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`Không nhận được ${event}`)); }, timeoutMs);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

// Chắc chắn KHÔNG nhận sự kiện trong một khoảng thời gian
function expectSilence(socket, event, predicate = () => true, ms = 600) {
  return new Promise((resolve, reject) => {
    const handler = (payload) => { if (predicate(payload)) { socket.off(event, handler); reject(new Error(`Không được nhận ${event}`)); } };
    socket.on(event, handler);
    setTimeout(() => { socket.off(event, handler); resolve(); }, ms);
  });
}

describe('=== NHẮN TIN THỜI GIAN THỰC ===', () => {
  // Đơn mới riêng cho file này: sinh viên mới nộp vào một tin FPT
  let fptToken, viettelToken, otherCandToken, candToken, applicationId, conversationId;
  const sockets = [];

  before(async () => {
    [fptToken, viettelToken, otherCandToken] = await Promise.all([
      login('hr@fpt.com'), login('hr@viettel.com.vn'), login('nguyenvanan@utehy.edu.vn')
    ]);
    const reg = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `chat.${stamp}@example.test`, password: 'Pass1234', role: 'candidate',
        fullName: 'Sinh Viên Nhắn Tin', phone: '0901111222', university: 'UTEHY', major: 'CNTT'
      })
    });
    candToken = reg.data.data.token;
    const cv = await request('/candidates/cvs', { method: 'POST', headers: auth(candToken), body: JSON.stringify({ title: 'CV chat', content: { skills: ['React'] } }) });
    const fptJob = (await request('/jobs?limit=50')).data.data.jobs.find((j) => j.company_id === 1);
    const apply = await request('/applications', { method: 'POST', headers: auth(candToken), body: JSON.stringify({ job_id: fptJob.id, cv_id: cv.data.data.id }) });
    assert.equal(apply.status, 201, JSON.stringify(apply.data));
    applicationId = apply.data.data.id;
  });

  after(() => sockets.forEach((s) => s.close()));

  describe('1. Kết nối socket', () => {
    test('Không có token hoặc token sai: bị từ chối', async () => {
      await assert.rejects(connect(undefined), /Yêu cầu đăng nhập/);
      await assert.rejects(connect('abc.def.ghi'), /Token không hợp lệ/);
    });

    test('Token đúng: kết nối được', async () => {
      const s = await connect(candToken);
      sockets.push(s);
      assert.ok(s.connected);
    });
  });

  describe('2. Mở cuộc trò chuyện', () => {
    test('Người ngoài (công ty khác, sinh viên khác) bị 403; admin bị 403', async () => {
      const body = JSON.stringify({ application_id: applicationId });
      assert.equal((await request('/conversations', { method: 'POST', headers: auth(viettelToken), body })).status, 403);
      assert.equal((await request('/conversations', { method: 'POST', headers: auth(otherCandToken), body })).status, 403);
      const adminToken = await login('admin@utehy.edu.vn');
      assert.equal((await request('/conversations', { method: 'POST', headers: auth(adminToken), body })).status, 403);
      assert.equal((await request('/conversations', { method: 'POST', headers: auth(fptToken), body: JSON.stringify({ application_id: 99999999 }) })).status, 404);
    });

    test('Hai bên cùng mở thì ra cùng một cuộc trò chuyện', async () => {
      const body = JSON.stringify({ application_id: applicationId });
      const [a, b] = await Promise.all([
        request('/conversations', { method: 'POST', headers: auth(candToken), body }),
        request('/conversations', { method: 'POST', headers: auth(fptToken), body })
      ]);
      assert.equal(a.status, 200, JSON.stringify(a.data));
      assert.equal(b.status, 200);
      assert.equal(a.data.data.id, b.data.data.id);
      conversationId = a.data.data.id;
      assert.equal(a.data.data.other_role, 'company');
      assert.equal(b.data.data.other_role, 'candidate');
      assert.equal(b.data.data.other_name, 'Sinh Viên Nhắn Tin');
    });
  });

  describe('3. Gửi và nhận tin', () => {
    test('Doanh nghiệp gửi: sinh viên nhận ngay qua socket, công ty khác không nhận', async () => {
      const candSocket = await connect(candToken);
      const viettelSocket = await connect(viettelToken);
      sockets.push(candSocket, viettelSocket);

      const text = `Chào em, mời em trao đổi thêm ${stamp}`;
      const received = waitFor(candSocket, 'message:new', (p) => p.message.body === text);
      const silent = expectSilence(viettelSocket, 'message:new');
      const res = await request(`/conversations/${conversationId}/messages`, {
        method: 'POST', headers: auth(fptToken), body: JSON.stringify({ body: `  ${text}  ` })
      });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      assert.equal(res.data.data.body, text, 'khoảng trắng đầu/cuối được cắt');

      const payload = await received;
      assert.equal(payload.conversation_id, conversationId);
      assert.equal(payload.message.read_at, null);
      await silent;
    });

    test('Người gửi cũng nhận sự kiện (đồng bộ các tab khác)', async () => {
      const fptSocket = await connect(fptToken);
      sockets.push(fptSocket);
      const echoed = waitFor(fptSocket, 'message:new', (p) => p.message.body === 'Tab khác');
      await request(`/conversations/${conversationId}/messages`, { method: 'POST', headers: auth(fptToken), body: JSON.stringify({ body: 'Tab khác' }) });
      await echoed;
    });

    test('Tin rỗng hoặc quá 2000 ký tự: 400; người ngoài gửi: 403; cuộc không tồn tại: 404', async () => {
      const url = `/conversations/${conversationId}/messages`;
      assert.equal((await request(url, { method: 'POST', headers: auth(candToken), body: JSON.stringify({ body: '   ' }) })).status, 400);
      assert.equal((await request(url, { method: 'POST', headers: auth(candToken), body: JSON.stringify({ body: 'a'.repeat(2001) }) })).status, 400);
      assert.equal((await request(url, { method: 'POST', headers: auth(viettelToken), body: JSON.stringify({ body: 'xin chào' }) })).status, 403);
      assert.equal((await request('/conversations/99999999/messages', { method: 'POST', headers: auth(candToken), body: JSON.stringify({ body: 'x' }) })).status, 404);
    });

    test('Người ngoài không đọc được lịch sử', async () => {
      assert.equal((await request(`/conversations/${conversationId}/messages`, { headers: auth(viettelToken) })).status, 403);
      assert.equal((await request(`/conversations/${conversationId}`, { headers: auth(otherCandToken) })).status, 403);
    });
  });

  describe('4. Chưa đọc, đã đọc, danh sách', () => {
    test('Sinh viên thấy 2 tin chưa đọc; đọc xong về 0 và doanh nghiệp nhận sự kiện đã đọc', async () => {
      const before1 = await request('/conversations/unread-count', { headers: auth(candToken) });
      assert.equal(before1.data.data.total, 2);

      const list = await request('/conversations', { headers: auth(candToken) });
      const conv = list.data.data.find((c) => c.id === conversationId);
      assert.equal(conv.unread_count, 2);
      assert.equal(conv.last_message, 'Tab khác');
      assert.equal(conv.last_message_mine, false);

      const fptSocket = await connect(fptToken);
      sockets.push(fptSocket);
      const readEvent = waitFor(fptSocket, 'conversation:read', (p) => p.conversation_id === conversationId);
      const marked = await request(`/conversations/${conversationId}/read`, { method: 'POST', headers: auth(candToken) });
      assert.equal(marked.data.data.marked, 2);
      await readEvent;

      assert.equal((await request('/conversations/unread-count', { headers: auth(candToken) })).data.data.total, 0);
      // Tin mình gửi không tính là chưa đọc của mình
      const fptUnread = (await request('/conversations', { headers: auth(fptToken) })).data.data.find((c) => c.id === conversationId);
      assert.equal(fptUnread.unread_count, 0);
    });

    test('Lịch sử phân trang: cũ → mới, có cờ has_more', async () => {
      // Hai bên gửi xen kẽ để không chạm giới hạn 30 tin/phút của mỗi tài khoản
      for (let i = 1; i <= 31; i++) {
        const token = i % 2 ? candToken : fptToken;
        const r = await request(`/conversations/${conversationId}/messages`, { method: 'POST', headers: auth(token), body: JSON.stringify({ body: `tin ${i}` }) });
        assert.equal(r.status, 201, `tin ${i}: ${JSON.stringify(r.data)}`);
      }
      const page1 = await request(`/conversations/${conversationId}/messages`, { headers: auth(fptToken) });
      assert.equal(page1.data.data.length, 30);
      assert.equal(page1.data.meta.has_more, true);
      assert.equal(page1.data.data.at(-1).body, 'tin 31');
      const ids = page1.data.data.map((m) => m.id);
      assert.deepEqual(ids, [...ids].sort((a, b) => a - b));

      const page2 = await request(`/conversations/${conversationId}/messages?before=${ids[0]}`, { headers: auth(fptToken) });
      assert.equal(page2.data.meta.has_more, false);
      assert.equal(page2.data.data.length, 3); // 2 tin của doanh nghiệp + "tin 1"
      assert.ok(page2.data.data.every((m) => m.id < ids[0]));
    });
  });

  describe('5. Thông báo đẩy tức thì', () => {
    test('Doanh nghiệp đổi trạng thái hồ sơ: sinh viên nhận notification:new qua socket', async () => {
      const candSocket = await connect(candToken);
      sockets.push(candSocket);
      const got = waitFor(candSocket, 'notification:new', (n) => n.type === 'application' && n.ref_id === applicationId);
      const res = await request(`/applications/${applicationId}/status`, { method: 'PATCH', headers: auth(fptToken), body: JSON.stringify({ status: 'viewed' }) });
      assert.equal(res.status, 200, JSON.stringify(res.data));
      const n = await got;
      assert.match(n.title, /Cập nhật hồ sơ ứng tuyển/);
      assert.ok(n.id > 0);
    });
  });
});
