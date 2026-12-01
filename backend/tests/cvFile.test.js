// Sửa CV tải lên: thay tệp tại chỗ hoặc tạo bản mới khi CV đã dùng ứng tuyển
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, BASE_URL } = require('./helpers');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const SERVER = BASE_URL.replace(/\/api\/?$/, '');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'cvs');
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const fileExists = (fileUrl) => fs.existsSync(path.join(UPLOAD_DIR, path.basename(fileUrl)));

// Ký token thẳng cho 2 sinh viên seed mà file test khác không dùng (đăng ký mới sẽ chạm giới hạn 50 lượt/15 phút)
const tokenFor = (userId) => jwt.sign({ id: userId, role: 'candidate' }, process.env.JWT_SECRET, { expiresIn: '10m' });

async function sendFile(method, url, token, { name = 'cv.pdf', type = 'application/pdf', body = PDF, isDefault } = {}) {
  const form = new FormData();
  form.append('file', new Blob([body], { type }), name);
  if (isDefault !== undefined) form.append('is_default', isDefault ? '1' : '0');
  const res = await fetch(`${SERVER}/api${url}`, { method, headers: auth(token), body: form });
  return { status: res.status, data: await res.json() };
}

const upload = (token, opts) => sendFile('POST', '/candidates/cvs/upload', token, opts);
const replace = (token, cvId, opts) => sendFile('PUT', `/candidates/cvs/${cvId}/file`, token, opts);
const getCvs = async (token) => (await request('/candidates/cvs', { headers: auth(token) })).data.data;

describe('=== SỬA CV TẢI LÊN ===', () => {
  let me;
  let other;
  const created = []; // file_url cần dọn sau khi chạy

  before(async () => {
    me = tokenFor(10); // Lê Quang Minh
    other = tokenFor(11); // Hoàng Thảo
  });

  after(async () => {
    created.forEach((url) => {
      const p = path.join(UPLOAD_DIR, path.basename(url));
      if (fs.existsSync(p)) fs.unlinkSync(p);
    });
    await pool.end();
  });

  test('CV chưa dùng ứng tuyển: thay tệp tại chỗ, tệp cũ bị xoá', async () => {
    const up = await upload(me);
    assert.equal(up.status, 201);
    const { id, file_url: oldUrl } = up.data.data;
    created.push(oldUrl);

    const res = await replace(me, id);
    if (res.data.data) created.push(res.data.data.file_url); // ghi trước khi assert để test fail vẫn dọn tệp
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.data.id, id);
    assert.equal(res.data.data.created_new, false);

    assert.notEqual(res.data.data.file_url, oldUrl);
    assert.ok(fileExists(res.data.data.file_url));
    assert.ok(!fileExists(oldUrl), 'Tệp cũ phải bị xoá');
    const cv = (await getCvs(me)).find((c) => c.id === id);
    assert.equal(cv.file_url, res.data.data.file_url);
  });

  test('CV đã dùng ứng tuyển: giữ CV cũ cho đơn đã nộp, tạo CV mới mặc định với tệp mới', async () => {
    const up = await upload(me, { isDefault: true });
    const { id: oldId, file_url: oldUrl } = up.data.data;
    created.push(oldUrl);

    const [[job]] = await pool.query(
      `SELECT j.id FROM jobs j WHERE j.status = 'approved' AND j.is_deleted = 0 AND (j.deadline IS NULL OR j.deadline >= CURDATE())
         AND NOT EXISTS (SELECT 1 FROM applications a JOIN candidates c ON c.id = a.candidate_id WHERE a.job_id = j.id AND c.user_id = 10)
       LIMIT 1`
    );
    const applied = await request('/applications', {
      method: 'POST', headers: auth(me), body: JSON.stringify({ job_id: job.id, cv_id: oldId })
    });
    assert.equal(applied.status, 201, JSON.stringify(applied.data));

    const res = await replace(me, oldId);
    if (res.data.data) created.push(res.data.data.file_url);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.data.created_new, true);
    assert.match(res.data.message, /đã dùng để ứng tuyển/);

    const cvs = await getCvs(me);
    const oldCv = cvs.find((c) => c.id === oldId);
    const newCv = cvs.find((c) => c.id === res.data.data.id);
    assert.equal(oldCv.file_url, oldUrl, 'CV cũ giữ nguyên tệp');
    assert.ok(fileExists(oldUrl), 'Tệp cũ còn trên đĩa cho doanh nghiệp xem');
    assert.equal(oldCv.is_default, 0);
    assert.equal(newCv.is_default, 1, 'CV mới nhận vai trò mặc định');
    assert.equal(newCv.title, oldCv.title);

    const [[app]] = await pool.query('SELECT cv_id FROM applications WHERE job_id = ? AND cv_id IN (?, ?)', [job.id, oldId, newCv.id]);
    assert.equal(app.cv_id, oldId, 'Đơn đã nộp vẫn trỏ CV cũ');
  });

  test('CV của người khác → 404, CV gốc không đổi', async () => {
    const up = await upload(me);
    created.push(up.data.data.file_url);
    const res = await replace(other, up.data.data.id);
    assert.equal(res.status, 404);
    const cv = (await getCvs(me)).find((c) => c.id === up.data.data.id);
    assert.equal(cv.file_url, up.data.data.file_url);
  });

  test('CV tạo trực tuyến → 400', async () => {
    const cv = await request('/candidates/cvs', {
      method: 'POST', headers: auth(me), body: JSON.stringify({ title: 'CV web', content: { skills: ['JS'] } })
    });
    const res = await replace(me, cv.data.data.id);
    assert.equal(res.status, 400);
    assert.match(res.data.message, /tạo trực tuyến/);
  });

  test('Tệp sai định dạng → 400', async () => {
    const up = await upload(me);
    created.push(up.data.data.file_url);
    const res = await replace(me, up.data.data.id, { name: 'cv.txt', type: 'text/plain', body: Buffer.from('abc') });
    assert.equal(res.status, 400);
  });
});
