// Cảnh báo việc mới + gợi ý việc làm
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { request, login, BASE_URL } = require('./helpers');
const { pool } = require('../config/db');
const { describeAlert } = require('../services/jobAlertService');

const SOCKET_URL = BASE_URL.replace(/\/api\/?$/, '');
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const stamp = Date.now();
// Từ khoá riêng của lần chạy này để không khớp nhầm tin của file test khác
const TOKEN = `Elixir${stamp}`;

async function registerCandidate(suffix) {
  const res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: `alert.${suffix}.${stamp}@example.test`, password: 'Pass1234', role: 'candidate',
      fullName: `Sinh Viên Cảnh Báo ${suffix}`, phone: '0902222333', university: 'UTEHY', major: 'Công nghệ thông tin'
    })
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { token: res.data.data.token, userId: res.data.data.user.id, candidateId: res.data.data.user.candidate_id };
}

function connect(token) {
  return new Promise((resolve, reject) => {
    const s = io(SOCKET_URL, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

// Ghi lại mọi thông báo socket nhận được để đếm
function collect(socket) {
  const got = [];
  socket.on('notification:new', (n) => got.push(n));
  return got;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('=== CẢNH BÁO VIỆC MỚI VÀ GỢI Ý ===', () => {
  let fptToken, adminToken;
  const sockets = [];

  async function createJob(fields) {
    const res = await request('/jobs', {
      method: 'POST',
      headers: auth(fptToken),
      body: JSON.stringify({
        title: `Thực tập sinh ${TOKEN}`,
        category_id: 1,
        job_type: 'internship',
        location: 'Hưng Yên',
        salary_min: 5000000,
        salary_max: 8000000,
        salary_negotiable: false,
        quantity: 2,
        deadline: '2099-12-31',
        description: 'Phát triển dịch vụ backend.',
        ...fields
      })
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    return res.data.data.id;
  }
  const approve = (jobId) => request(`/admin/jobs/${jobId}/review`, {
    method: 'PATCH', headers: auth(adminToken), body: JSON.stringify({ status: 'approved' })
  });

  before(async () => {
    [fptToken, adminToken] = await Promise.all([login('hr@fpt.com'), login('admin@utehy.edu.vn')]);
  });
  after(async () => {
    sockets.forEach((s) => s.close());
    await pool.end();
  });

  describe('1. Quản lý cảnh báo', () => {
    let me, other;
    before(async () => {
      me = await registerCandidate('crud');
      other = await registerCandidate('other');
    });

    test('Khách 401, doanh nghiệp 403', async () => {
      assert.equal((await request('/job-alerts')).status, 401);
      assert.equal((await request('/job-alerts', { headers: auth(fptToken) })).status, 403);
    });

    test('Không có điều kiện nào: 400; lương min > max: 400; ngành không tồn tại: 400', async () => {
      const post = (body) => request('/job-alerts', { method: 'POST', headers: auth(me.token), body: JSON.stringify(body) });
      assert.equal((await post({})).status, 400);
      assert.equal((await post({ keyword: '   ', location: '' })).status, 400);
      assert.equal((await post({ min_salary: 9000000, max_salary: 5000000 })).status, 400);
      assert.equal((await post({ category_id: 999999 })).status, 400);
    });

    test('Tạo được, có nhãn dễ đọc; tạo trùng hệt: 409; tối đa 5 cảnh báo', async () => {
      const post = (body) => request('/job-alerts', { method: 'POST', headers: auth(me.token), body: JSON.stringify(body) });
      const first = await post({ keyword: 'React', location: 'Hà Nội', job_type: 'internship', min_salary: 5000000 });
      assert.equal(first.status, 201, JSON.stringify(first.data));
      assert.equal(first.data.data.label, 'React, Hà Nội, Thực tập, từ 5 triệu');
      assert.equal(first.data.data.is_active, true);
      assert.equal((await post({ keyword: 'React', location: 'Hà Nội', job_type: 'internship', min_salary: 5000000 })).status, 409);

      for (const kw of ['Java', 'Python', 'Go', 'PHP']) assert.equal((await post({ keyword: kw })).status, 201);
      const sixth = await post({ keyword: 'Rust' });
      assert.equal(sixth.status, 400);
      assert.match(sixth.data.message, /5 cảnh báo/);
      assert.equal((await request('/job-alerts', { headers: auth(me.token) })).data.data.length, 5);
    });

    test('Bật/tắt, xoá; sinh viên khác không sửa/xoá được (404)', async () => {
      const list = (await request('/job-alerts', { headers: auth(me.token) })).data.data;
      const id = list[0].id;
      assert.equal((await request(`/job-alerts/${id}`, { method: 'PATCH', headers: auth(other.token), body: JSON.stringify({ is_active: false }) })).status, 404);
      assert.equal((await request(`/job-alerts/${id}`, { method: 'DELETE', headers: auth(other.token) })).status, 404);
      assert.equal((await request(`/job-alerts/${id}`, { method: 'PATCH', headers: auth(me.token), body: JSON.stringify({ is_active: 'no' }) })).status, 400);

      const off = await request(`/job-alerts/${id}`, { method: 'PATCH', headers: auth(me.token), body: JSON.stringify({ is_active: false }) });
      assert.equal(off.status, 200);
      const after1 = (await request('/job-alerts', { headers: auth(me.token) })).data.data.find((a) => a.id === id);
      assert.equal(after1.is_active, false);
      assert.equal((await request(`/job-alerts/${id}`, { method: 'DELETE', headers: auth(me.token) })).status, 200);
      assert.equal((await request('/job-alerts', { headers: auth(me.token) })).data.data.length, 4);
    });

    test('Nhãn cảnh báo', () => {
      assert.equal(describeAlert({ category_name: 'Công nghệ thông tin', max_salary: 5000000 }), 'Công nghệ thông tin, dưới 5 triệu');
      assert.equal(describeAlert({ min_salary: 5000000, max_salary: 10000000 }), '5 triệu–10 triệu');
    });
  });

  describe('2. Thông báo khi admin duyệt tin', () => {
    let watcher, quiet, paused, watcherInbox, quietInbox, pausedInbox;

    before(async () => {
      [watcher, quiet, paused] = await Promise.all([registerCandidate('watch'), registerCandidate('quiet'), registerCandidate('paused')]);
      const post = (who, body) => request('/job-alerts', { method: 'POST', headers: auth(who.token), body: JSON.stringify(body) });
      // watcher có hai cảnh báo cùng khớp tin Hưng Yên → vẫn chỉ được báo một lần
      assert.equal((await post(watcher, { keyword: TOKEN, location: 'Hưng Yên' })).status, 201);
      assert.equal((await post(watcher, { keyword: TOKEN, job_type: 'internship' })).status, 201);
      // quiet chỉ quan tâm Đà Nẵng
      assert.equal((await post(quiet, { keyword: TOKEN, location: 'Đà Nẵng' })).status, 201);
      // paused khớp nhưng đã tắt cảnh báo
      const p = await post(paused, { keyword: TOKEN });
      await request(`/job-alerts/${p.data.data.id}`, { method: 'PATCH', headers: auth(paused.token), body: JSON.stringify({ is_active: false }) });

      const sockets3 = await Promise.all([connect(watcher.token), connect(quiet.token), connect(paused.token)]);
      sockets.push(...sockets3);
      [watcherInbox, quietInbox, pausedInbox] = sockets3.map(collect);
    });

    const jobNotes = (inbox, jobId) => inbox.filter((n) => n.type === 'job' && n.ref_id === jobId);

    test('Tin còn chờ duyệt: chưa ai được báo', async () => {
      const jobId = await createJob({});
      await sleep(300);
      assert.equal(jobNotes(watcherInbox, jobId).length, 0);
    });

    test('Admin duyệt: đúng người khớp được báo đúng một lần; không khớp hoặc đã tắt thì không', async () => {
      const jobId = await createJob({});
      const res = await approve(jobId);
      assert.equal(res.status, 200, JSON.stringify(res.data));
      await sleep(400);

      const notes = jobNotes(watcherInbox, jobId);
      assert.equal(notes.length, 1);
      assert.match(notes[0].title, /Tin mới khớp cảnh báo/);
      assert.match(notes[0].body, new RegExp(TOKEN));
      assert.equal(jobNotes(quietInbox, jobId).length, 0);
      assert.equal(jobNotes(pausedInbox, jobId).length, 0);

      const [hits] = await pool.query('SELECT * FROM job_alert_hits WHERE job_id = ?', [jobId]);
      assert.equal(hits.length, 1);
      assert.equal(hits[0].candidate_id, watcher.candidateId);

      // Duyệt lại (vd. sau khi sửa tin) không báo trùng
      assert.equal((await approve(jobId)).status, 200);
      await sleep(300);
      assert.equal(jobNotes(watcherInbox, jobId).length, 1);
      const [[row]] = await pool.query("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND type = 'job' AND ref_id = ?", [watcher.userId, jobId]);
      assert.equal(row.n, 1);
    });

    test('Duyệt qua PATCH /jobs/:id/status cũng báo; tin bị từ chối thì không', async () => {
      const viaStatus = await createJob({ location: 'Đà Nẵng' });
      const r1 = await request(`/jobs/${viaStatus}/status`, { method: 'PATCH', headers: auth(adminToken), body: JSON.stringify({ status: 'approved' }) });
      assert.equal(r1.status, 200, JSON.stringify(r1.data));
      const rejected = await createJob({ location: 'Đà Nẵng' });
      await request(`/admin/jobs/${rejected}/review`, { method: 'PATCH', headers: auth(adminToken), body: JSON.stringify({ status: 'rejected', reject_reason: 'Thiếu mô tả' }) });
      await sleep(400);
      assert.equal(jobNotes(quietInbox, viaStatus).length, 1);
      assert.equal(jobNotes(quietInbox, rejected).length, 0);
    });
  });

  describe('3. Gợi ý cho bạn', () => {
    test('Doanh nghiệp 403', async () => {
      assert.equal((await request('/job-alerts/recommendations', { headers: auth(fptToken) })).status, 403);
    });

    test('Theo ngành học và tỉnh: chỉ tin đang mở, chưa nộp, có lý do', async () => {
      const me = await registerCandidate('rec');
      await pool.query("UPDATE candidates SET address = 'Cầu Giấy, Hà Nội' WHERE id = ?", [me.candidateId]);
      const res = await request('/job-alerts/recommendations', { headers: auth(me.token) });
      assert.equal(res.status, 200);
      const jobs = res.data.data;
      assert.ok(jobs.length > 0 && jobs.length <= 6);
      for (const job of jobs) {
        assert.equal(job.status, 'approved');
        assert.ok(!job.deadline || new Date(job.deadline) >= new Date(new Date().toDateString()));
        assert.ok(job.recommend_reasons.length > 0);
      }
      assert.ok(jobs.some((j) => j.recommend_reasons.some((r) => /Hợp ngành Công nghệ thông tin/.test(r))));
      const scores = jobs.map((j) => j.recommend_score);
      assert.deepEqual(scores, [...scores].sort((a, b) => b - a));

      // Nộp đơn vào tin đứng đầu thì tin đó không còn trong gợi ý
      const cv = await request('/candidates/cvs', { method: 'POST', headers: auth(me.token), body: JSON.stringify({ title: 'CV', content: { skills: ['JS'] } }) });
      await request('/applications', { method: 'POST', headers: auth(me.token), body: JSON.stringify({ job_id: jobs[0].id, cv_id: cv.data.data.id }) });
      const again = (await request('/job-alerts/recommendations', { headers: auth(me.token) })).data.data;
      assert.ok(!again.some((j) => j.id === jobs[0].id));
    });

    test('Cảnh báo khớp được ưu tiên và ghi rõ lý do', async () => {
      const me = await registerCandidate('rec2');
      await pool.query("UPDATE candidates SET major = NULL, address = NULL WHERE id = ?", [me.candidateId]);
      assert.deepEqual((await request('/job-alerts/recommendations', { headers: auth(me.token) })).data.data, []);
      await request('/job-alerts', { method: 'POST', headers: auth(me.token), body: JSON.stringify({ location: 'Hưng Yên' }) });
      const jobs = (await request('/job-alerts/recommendations', { headers: auth(me.token) })).data.data;
      assert.ok(jobs.length > 0);
      assert.ok(jobs.every((j) => /Hưng Yên/.test(j.location)));
      assert.ok(jobs.every((j) => j.recommend_reasons[0] === 'Khớp cảnh báo "Hưng Yên"'));
    });
  });
});
