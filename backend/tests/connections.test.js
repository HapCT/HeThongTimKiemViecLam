// Kết nối hai chiều: sinh viên quan tâm công ty, doanh nghiệp mời sinh viên ứng tuyển
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { request } = require('./helpers');
const { pool } = require('../config/db');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
// Ký token thẳng (đăng nhập thêm sẽ chạm giới hạn 50 lượt/15 phút của cả bộ test)
const tokenFor = (userId, role) => jwt.sign({ id: userId, role }, process.env.JWT_SECRET, { expiresIn: '10m' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// MoMo (company 4, user 5) và Trần Thị Mai (candidate 3, user 9): file test khác không dùng hai tài khoản này
const COMPANY_ID = 4;
const MAI = { userId: 9, candidateId: 3 };
const THAO = { userId: 11, candidateId: 5 };

const post = (path, token, body) => request(path, { method: 'POST', headers: auth(token), body: JSON.stringify(body) });
const patch = (path, token, body) => request(path, { method: 'PATCH', headers: auth(token), body: JSON.stringify(body) });
const del = (path, token) => request(path, { method: 'DELETE', headers: auth(token) });
const get = (path, token) => request(path, { headers: auth(token) });

describe('=== QUAN TÂM CÔNG TY & LỜI MỜI ỨNG TUYỂN ===', () => {
  let company;
  let otherCompany;
  let mai;
  let thao;
  let admin;
  let openJob;
  let expiredJob;
  let fptJob;

  before(async () => {
    company = tokenFor(5, 'company');
    otherCompany = tokenFor(2, 'company'); // FPT
    mai = tokenFor(MAI.userId, 'candidate');
    thao = tokenFor(THAO.userId, 'candidate');
    admin = tokenFor(1, 'admin');
    [[openJob]] = await pool.query(
      "SELECT id FROM jobs WHERE company_id = ? AND status = 'approved' AND is_deleted = 0 AND (deadline IS NULL OR deadline >= CURDATE()) LIMIT 1",
      [COMPANY_ID]
    );
    [[expiredJob]] = await pool.query('SELECT id FROM jobs WHERE company_id = ? AND deadline < CURDATE() LIMIT 1', [COMPANY_ID]);
    [[fptJob]] = await pool.query("SELECT id FROM jobs WHERE company_id = 1 AND status = 'approved' LIMIT 1");
    assert.ok(openJob && expiredJob && fptJob, 'Seed phải có tin MoMo còn hạn, hết hạn và một tin FPT');
  });

  after(async () => {
    await pool.query('DELETE FROM company_follows WHERE candidate_id IN (?, ?)', [MAI.candidateId, THAO.candidateId]);
    await pool.query('UPDATE candidates SET is_discoverable = 1 WHERE id IN (?, ?)', [MAI.candidateId, THAO.candidateId]);
    await pool.end();
  });

  describe('1. Quan tâm công ty', () => {
    test('Quan tâm, bấm lại vẫn một lần, bỏ quan tâm; trang công ty trả đúng trạng thái', async () => {
      const first = await post(`/companies/${COMPANY_ID}/follow`, mai);
      assert.equal(first.status, 200, JSON.stringify(first.data));
      const again = await post(`/companies/${COMPANY_ID}/follow`, mai);
      assert.equal(again.data.data.follower_count, first.data.data.follower_count, 'Bấm hai lần không đếm hai lần');

      const page = await get(`/companies/${COMPANY_ID}`, mai);
      assert.equal(page.data.data.is_following, true);
      assert.equal(page.data.data.follower_count, first.data.data.follower_count);
      const guest = await request(`/companies/${COMPANY_ID}`);
      assert.equal(guest.data.data.is_following, false, 'Khách không bị tính là đang quan tâm');

      const list = await get('/companies/following', mai);
      assert.ok(list.data.data.some((c) => c.id === COMPANY_ID));

      const off = await del(`/companies/${COMPANY_ID}/follow`, mai);
      assert.equal(off.data.data.is_following, false);
      assert.equal(off.data.data.follower_count, first.data.data.follower_count - 1);
    });

    test('Doanh nghiệp không bấm quan tâm được; công ty không tồn tại → 404', async () => {
      assert.equal((await post(`/companies/${COMPANY_ID}/follow`, otherCompany)).status, 403);
      assert.equal((await post('/companies/999999/follow', mai)).status, 404);
    });

    test('Tin mới của công ty được duyệt → người quan tâm nhận thông báo, duyệt lại không báo trùng', async () => {
      await post(`/companies/${COMPANY_ID}/follow`, thao);
      const created = await post('/jobs', company, {
        title: `Thực tập sinh Quan tâm ${Date.now()}`, category_id: 1, job_type: 'internship', location: 'Hà Nội',
        salary_negotiable: true, quantity: 1, deadline: '2099-12-31', description: 'Tin thử cho người quan tâm.'
      });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      const jobId = created.data.data.id;

      const review = (status) => patch(`/admin/jobs/${jobId}/review`, admin, { status });
      assert.equal((await review('approved')).status, 200);
      await sleep(300);
      const notes = async () => {
        const [rows] = await pool.query("SELECT id FROM notifications WHERE user_id = ? AND type = 'job' AND ref_id = ?", [THAO.userId, jobId]);
        return rows.length;
      };
      assert.equal(await notes(), 1);

      await patch(`/admin/jobs/${jobId}/review`, admin, { status: 'rejected', reject_reason: 'Thử duyệt lại' });
      await review('approved');
      await sleep(300);
      assert.equal(await notes(), 1, 'Duyệt lại không báo lần nữa');
      await pool.query('UPDATE jobs SET is_deleted = 1 WHERE id = ?', [jobId]);
    });
  });

  describe('2. Tìm ứng viên', () => {
    test('Lọc "chỉ sinh viên quan tâm" và cờ is_follower', async () => {
      await post(`/companies/${COMPANY_ID}/follow`, mai);
      const res = await get('/candidates/search?followers=1&limit=50', company);
      assert.equal(res.status, 200);
      assert.ok(res.data.data.some((c) => c.id === MAI.candidateId));
      assert.ok(res.data.data.every((c) => c.is_follower === true));

      const all = await get('/candidates/search?limit=50', otherCompany);
      const maiForFpt = all.data.data.find((c) => c.id === MAI.candidateId);
      assert.equal(maiForFpt.is_follower, false, 'Mai quan tâm MoMo chứ không phải FPT');
    });

    test('Tắt "Cho doanh nghiệp tìm thấy tôi" → biến mất khỏi tìm kiếm và không mời được', async () => {
      const off = await request('/auth/profile', { method: 'PUT', headers: auth(thao), body: JSON.stringify({ is_discoverable: false }) });
      assert.equal(off.status, 200, JSON.stringify(off.data));
      assert.equal(off.data.data.is_discoverable, 0);

      const res = await get('/candidates/search?limit=50', company);
      assert.ok(!res.data.data.some((c) => c.id === THAO.candidateId));
      const followersOnly = await get('/candidates/search?followers=1&limit=50', company);
      assert.ok(!followersOnly.data.data.some((c) => c.id === THAO.candidateId), 'Đang quan tâm nhưng đã ẩn thì vẫn ẩn');

      const invite = await post('/invitations', company, { job_id: openJob.id, candidate_id: THAO.candidateId });
      assert.equal(invite.status, 404);
    });
  });

  describe('3. Lời mời ứng tuyển', () => {
    let inviteId;

    test('Mời hợp lệ: sinh viên có thông báo, kết quả tìm kiếm ghi đã mời', async () => {
      const res = await post('/invitations', company, { job_id: openJob.id, candidate_id: MAI.candidateId, message: 'Hồ sơ của bạn rất hợp.' });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      inviteId = res.data.data.id;

      const [[note]] = await pool.query("SELECT title FROM notifications WHERE user_id = ? AND type = 'invitation' AND ref_id = ?", [MAI.userId, inviteId]);
      assert.ok(note, 'Sinh viên phải có thông báo lời mời');

      const search = await get('/candidates/search?followers=1&limit=50', company);
      assert.ok(search.data.data.find((c) => c.id === MAI.candidateId).invited_job_ids.includes(openJob.id));
    });

    test('Mời sai: lặp lại, tin hết hạn, tin công ty khác, sinh viên không tồn tại, sinh viên tự mời', async () => {
      assert.equal((await post('/invitations', company, { job_id: openJob.id, candidate_id: MAI.candidateId })).status, 409);
      assert.equal((await post('/invitations', company, { job_id: expiredJob.id, candidate_id: MAI.candidateId })).status, 400);
      assert.equal((await post('/invitations', company, { job_id: fptJob.id, candidate_id: MAI.candidateId })).status, 404);
      assert.equal((await post('/invitations', company, { job_id: openJob.id, candidate_id: 999999 })).status, 404);
      assert.equal((await post('/invitations', mai, { job_id: openJob.id, candidate_id: MAI.candidateId })).status, 403);
      assert.equal((await post('/invitations', company, { candidate_id: MAI.candidateId })).status, 400);
    });

    test('Hai bên xem danh sách lời mời; sinh viên khác không trả lời hộ được', async () => {
      const mine = await get('/invitations', mai);
      const item = mine.data.data.find((i) => i.id === inviteId);
      assert.equal(item.status, 'pending');
      assert.equal(item.company_id, COMPANY_ID);
      assert.equal(item.job_open, 1);

      const sent = await get('/invitations', company);
      assert.ok(sent.data.data.some((i) => i.id === inviteId && i.candidate_id === MAI.candidateId));
      const fptSent = await get('/invitations', otherCompany);
      assert.ok(!fptSent.data.data.some((i) => i.id === inviteId), 'Công ty khác không thấy lời mời của MoMo');

      assert.equal((await patch(`/invitations/${inviteId}`, thao, { status: 'declined' })).status, 404);
      assert.equal((await patch(`/invitations/${inviteId}`, mai, { status: 'maybe' })).status, 400);
    });

    test('Từ chối thì báo doanh nghiệp; trả lời lần hai → 409; nộp đơn sau đó vẫn chuyển thành đã nhận', async () => {
      const declined = await patch(`/invitations/${inviteId}`, mai, { status: 'declined' });
      assert.equal(declined.status, 200);
      const [[note]] = await pool.query("SELECT id FROM notifications WHERE user_id = 5 AND type = 'invitation' AND ref_id = ?", [inviteId]);
      assert.ok(note, 'Doanh nghiệp nhận thông báo bị từ chối');
      assert.equal((await patch(`/invitations/${inviteId}`, mai, { status: 'accepted' })).status, 409);

      // Đổi ý: nộp đơn vào tin đó → lời mời thành accepted
      const [[cv]] = await pool.query('SELECT id FROM cvs WHERE candidate_id = ? LIMIT 1', [MAI.candidateId]);
      const applied = await post('/applications', mai, { job_id: openJob.id, cv_id: cv.id });
      assert.equal(applied.status, 201, JSON.stringify(applied.data));
      const [[row]] = await pool.query('SELECT status FROM job_invitations WHERE id = ?', [inviteId]);
      assert.equal(row.status, 'accepted');

      // Đã nộp rồi thì không mời lại được (kể cả khi xoá lời mời cũ)
      await pool.query('DELETE FROM job_invitations WHERE id = ?', [inviteId]);
      assert.equal((await post('/invitations', company, { job_id: openJob.id, candidate_id: MAI.candidateId })).status, 409);
      await pool.query('DELETE FROM applications WHERE id = ?', [applied.data.data.id]);
    });

    test('Quá 30 lời mời trong ngày → 429', async () => {
      // Giả lập 30 lời mời hôm nay bằng các bản ghi tạm (mỗi (tin, sinh viên) chỉ một dòng nên dùng nhiều tin tạm)
      const tempJobs = [];
      for (let i = 0; i < 30; i += 1) {
        const [r] = await pool.query(
          "INSERT INTO jobs (company_id, category_id, title, job_type, location, status, description, deadline) VALUES (?, 1, ?, 'internship', 'Hà Nội', 'pending', 'tạm', '2099-12-31')",
          [COMPANY_ID, `Tin tạm ${i}`]
        );
        tempJobs.push(r.insertId);
        await pool.query('INSERT INTO job_invitations (job_id, company_id, candidate_id) VALUES (?, ?, ?)', [r.insertId, COMPANY_ID, 1]);
      }
      try {
        const res = await post('/invitations', company, { job_id: openJob.id, candidate_id: MAI.candidateId });
        assert.equal(res.status, 429);
      } finally {
        await pool.query('DELETE FROM job_invitations WHERE job_id IN (?)', [tempJobs]);
        await pool.query('DELETE FROM jobs WHERE id IN (?)', [tempJobs]);
      }
    });
  });
});
