// Logo doanh nghiệp, ảnh đại diện và kiểm dữ liệu PUT /auth/profile
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { request, BASE_URL } = require('./helpers');
const { pool } = require('../config/db');

const SERVER = BASE_URL.replace(/\/api\/?$/, '');
const IMG_DIR = path.join(__dirname, '..', 'uploads', 'images');
const auth = (token) => ({ Authorization: `Bearer ${token}` });
// Ký token thẳng (đăng ký/đăng nhập thêm sẽ chạm giới hạn 50 lượt/15 phút của cả bộ test)
const tokenFor = (userId, role) => jwt.sign({ id: userId, role }, process.env.JWT_SECRET, { expiresIn: '10m' });
// PNG 1x1
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const imageExists = (url) => fs.existsSync(path.join(IMG_DIR, path.basename(url)));

async function uploadImage(url, token, { name = 'logo.png', type = 'image/png', body = PNG } = {}) {
  const form = new FormData();
  form.append('image', new Blob([body], { type }), name);
  const res = await fetch(`${SERVER}/api${url}`, { method: 'POST', headers: auth(token), body: form });
  return { status: res.status, data: await res.json() };
}

const putProfile = (token, body) => request('/auth/profile', { method: 'PUT', headers: auth(token), body: JSON.stringify(body) });

describe('=== LOGO DOANH NGHIỆP VÀ ẢNH ĐẠI DIỆN ===', () => {
  const COMPANY_USER = 5; // MoMo, file test khác không sửa hồ sơ công ty này
  const CANDIDATE_USER = 11; // Hoàng Thảo
  let company;
  let candidate;
  let original;
  const created = [];

  before(async () => {
    company = tokenFor(COMPANY_USER, 'company');
    candidate = tokenFor(CANDIDATE_USER, 'candidate');
    [[original]] = await pool.query('SELECT name, website, logo_url FROM companies WHERE user_id = ?', [COMPANY_USER]);
  });

  after(async () => {
    await pool.query('UPDATE companies SET name = ?, website = ?, logo_url = ? WHERE user_id = ?',
      [original.name, original.website, original.logo_url, COMPANY_USER]);
    created.forEach((url) => { if (imageExists(url)) fs.unlinkSync(path.join(IMG_DIR, path.basename(url))); });
    await pool.end();
  });

  test('Doanh nghiệp tải logo: lưu vào hồ sơ, tải lần nữa thì ảnh cũ bị xoá', async () => {
    const first = await uploadImage('/companies/upload-logo', company);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    created.push(first.data.data.url);
    const me = await request('/auth/me', { headers: auth(company) });
    assert.equal(me.data.data.logo_url, first.data.data.url);

    const second = await uploadImage('/companies/upload-logo', company);
    created.push(second.data.data.url);
    assert.ok(imageExists(second.data.data.url));
    assert.ok(!imageExists(first.data.data.url), 'Logo cũ phải bị xoá khỏi máy');
  });

  test('Thay link logo ngoài (seed) bằng ảnh tải lên: không lỗi, link ngoài giữ nguyên trong seed', async () => {
    await pool.query('UPDATE companies SET logo_url = ? WHERE user_id = ?', ['https://example.com/logo.png', COMPANY_USER]);
    const res = await uploadImage('/companies/upload-logo', company);
    assert.equal(res.status, 200);
    created.push(res.data.data.url);
  });

  test('Sinh viên gọi route logo → 403; tệp không phải ảnh → 400', async () => {
    const forbidden = await uploadImage('/companies/upload-logo', candidate);
    assert.equal(forbidden.status, 403);
    const wrongType = await uploadImage('/companies/upload-logo', company, { name: 'a.txt', type: 'text/plain', body: Buffer.from('x') });
    assert.equal(wrongType.status, 400);
  });

  test('Sinh viên tải ảnh đại diện vẫn chạy như cũ', async () => {
    const res = await uploadImage('/candidates/upload-avatar', candidate, { name: 'me.png' });
    assert.equal(res.status, 200);
    created.push(res.data.data.url);
    const me = await request('/auth/me', { headers: auth(candidate) });
    assert.equal(me.data.data.avatar_url, res.data.data.url);
  });

  test('Doanh nghiệp sửa thông tin hợp lệ → 200', async () => {
    const res = await putProfile(company, { name: 'MoMo Test', website: 'https://momo.vn', industry: 'Fintech', logo_url: 'https://example.com/a.png' });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.data.name, 'MoMo Test');
    assert.equal(res.data.data.website, 'https://momo.vn');
  });

  test('Link ảnh javascript:/data: hoặc có dấu nháy → 400; tên doanh nghiệp rỗng → 400; website sai → 400', async () => {
    for (const logo_url of ['javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://x.com/a.png" onerror="alert(1)']) {
      const res = await putProfile(company, { logo_url });
      assert.equal(res.status, 400, `${logo_url} phải bị chặn`);
    }
    assert.equal((await putProfile(candidate, { avatar_url: 'javascript:alert(1)' })).status, 400);
    assert.equal((await putProfile(company, { name: '   ' })).status, 400);
    assert.equal((await putProfile(company, { website: 'momo.vn' })).status, 400);

    const [[row]] = await pool.query('SELECT logo_url FROM companies WHERE user_id = ?', [COMPANY_USER]);
    assert.equal(row.logo_url, 'https://example.com/a.png', 'Yêu cầu bị chặn không ghi gì vào DB');
  });

  test('Form hồ sơ sinh viên gửi đủ trường như web (số, ngày, null) vẫn hợp lệ', async () => {
    const res = await putProfile(candidate, {
      full_name: 'Hoàng Thảo', phone: '0900000000', gender: 'female', birth_date: '2004-05-01', address: 'Hưng Yên',
      avatar_url: null, university: 'UTEHY', major: 'Kế toán', graduation_year: 2026, gpa: 3.4, bio: undefined
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
  });
});
