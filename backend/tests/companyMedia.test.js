// Ảnh bìa, album ảnh công ty và trạng thái đối tác do admin đặt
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
const tokenFor = (userId, role) => jwt.sign({ id: userId, role }, process.env.JWT_SECRET, { expiresIn: '10m' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const exists = (url) => fs.existsSync(path.join(IMG_DIR, path.basename(url)));

async function upload(url, token, fields = {}) {
  const form = new FormData();
  form.append('image', new Blob([PNG], { type: 'image/png' }), 'a.png');
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  const res = await fetch(`${SERVER}/api${url}`, { method: 'POST', headers: auth(token), body: form });
  return { status: res.status, data: await res.json() };
}

// Rikkeisoft (company 5, user 6): file test khác không đổi ảnh hay đối tác của công ty này
const COMPANY_ID = 5;

describe('=== ẢNH CÔNG TY & ĐỐI TÁC ===', () => {
  let company;
  let otherCompany;
  let candidate;
  let admin;
  let original;
  const created = [];

  before(async () => {
    company = tokenFor(6, 'company');
    otherCompany = tokenFor(2, 'company');
    candidate = tokenFor(10, 'candidate');
    admin = tokenFor(1, 'admin');
    [[original]] = await pool.query('SELECT cover_url, is_partner, partner_since, partner_note FROM companies WHERE id = ?', [COMPANY_ID]);
  });

  after(async () => {
    await pool.query('UPDATE companies SET cover_url = ?, is_partner = ?, partner_since = ?, partner_note = ? WHERE id = ?',
      [original.cover_url, original.is_partner, original.partner_since, original.partner_note, COMPANY_ID]);
    const [rows] = await pool.query('SELECT url FROM company_photos WHERE company_id = ? AND url NOT LIKE ?', [COMPANY_ID, '%seed_company%']);
    await pool.query('DELETE FROM company_photos WHERE company_id = ? AND url NOT LIKE ?', [COMPANY_ID, '%seed_company%']);
    [...created, ...rows.map((r) => r.url)].forEach((url) => {
      const p = path.join(IMG_DIR, path.basename(url));
      if (url.includes('IMG_') && fs.existsSync(p)) fs.unlinkSync(p);
    });
    await pool.end();
  });

  test('Seed có logo, ảnh bìa và 3 ảnh album lưu trên máy chủ, không còn link ngoài', async () => {
    const res = await request(`/companies/${COMPANY_ID}`);
    const c = res.data.data;
    assert.match(c.logo_url, /^\/uploads\/images\/seed_company5_logo\.png$/);
    assert.match(c.cover_url, /^\/uploads\/images\/seed_company5_cover\.png$/);
    assert.equal(c.photos.length, 3);
    assert.ok(exists(c.logo_url) && exists(c.cover_url) && c.photos.every((p) => exists(p.url)));
    assert.equal(typeof c.hired_count, 'number');
    const [external] = await pool.query("SELECT id FROM companies WHERE logo_url LIKE 'http%'");
    assert.equal(external.length, 0);
  });

  test('Tải ảnh bìa: lưu vào hồ sơ; tải lần nữa thì ảnh bìa cũ bị xoá', async () => {
    const first = await upload('/companies/upload-cover', company);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    created.push(first.data.data.url);
    const second = await upload('/companies/upload-cover', company);
    created.push(second.data.data.url);
    assert.ok(!exists(first.data.data.url), 'Ảnh bìa cũ phải bị xoá');
    assert.ok(exists('/uploads/images/seed_company5_cover.png'), 'Ảnh mẫu seed dùng chung với CSDL dev, không được xoá');
    const page = await request(`/companies/${COMPANY_ID}`);
    assert.equal(page.data.data.cover_url, second.data.data.url);
  });

  test('Ảnh thật (real_) và logo nhập (import_logo_) không bị xoá khi công ty đổi ảnh', async () => {
    for (const name of ['real_test_cover.png', 'import_logo_test.png']) {
      const file = path.join(IMG_DIR, name);
      fs.writeFileSync(file, PNG);
      try {
        await pool.query('UPDATE companies SET cover_url = ? WHERE id = ?', [`/uploads/images/${name}`, COMPANY_ID]);
        const res = await upload('/companies/upload-cover', company);
        assert.equal(res.status, 200, JSON.stringify(res.data));
        created.push(res.data.data.url);
        assert.ok(fs.existsSync(file), `${name} phải còn`);
      } finally {
        fs.rmSync(file, { force: true });
      }
    }
  });

  test('Album: thêm có chú thích, tối đa 8 ảnh, công ty khác không xoá được, xoá thì mất tệp', async () => {
    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM company_photos WHERE company_id = ?', [COMPANY_ID]);
    const added = [];
    for (let i = Number(total); i < 8; i += 1) {
      const res = await upload('/companies/photos', company, { caption: `Ảnh thử ${i}` });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      added.push(res.data.data);
    }
    const over = await upload('/companies/photos', company, { caption: 'Thừa' });
    assert.equal(over.status, 400);
    assert.match(over.data.message, /tối đa 8/);

    const photo = added[0];
    assert.equal((await request(`/companies/photos/${photo.id}`, { method: 'DELETE', headers: auth(otherCompany) })).status, 404);
    assert.ok(exists(photo.url));
    const del = await request(`/companies/photos/${photo.id}`, { method: 'DELETE', headers: auth(company) });
    assert.equal(del.status, 200);
    assert.ok(!exists(photo.url), 'Xoá ảnh thì xoá cả tệp');

    const page = await request(`/companies/${COMPANY_ID}`);
    assert.ok(page.data.data.photos.some((p) => p.caption === 'Ảnh thử 3' || p.caption?.startsWith('Ảnh thử')));
    assert.ok(!page.data.data.photos.some((p) => p.id === photo.id));
  });

  test('Chú thích quá 150 ký tự → 400; sinh viên gọi route ảnh công ty → 403', async () => {
    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM company_photos WHERE company_id = ?', [COMPANY_ID]);
    if (Number(total) < 8) {
      assert.equal((await upload('/companies/photos', company, { caption: 'x'.repeat(151) })).status, 400);
    }
    assert.equal((await upload('/companies/upload-cover', candidate)).status, 403);
    assert.equal((await upload('/companies/photos', candidate)).status, 403);
  });

  test('Admin bật/tắt đối tác; doanh nghiệp tự bật → 403; năm sai → 400', async () => {
    const patch = (token, body) => request(`/admin/companies/${COMPANY_ID}/partner`, { method: 'PATCH', headers: auth(token), body: JSON.stringify(body) });
    assert.equal((await patch(company, { is_partner: true })).status, 403);
    assert.equal((await patch(admin, { is_partner: true, partner_since: 1999 })).status, 400);
    assert.equal((await patch(admin, { is_partner: true, partner_since: new Date().getFullYear() + 1 })).status, 400);
    assert.equal((await patch(admin, { is_partner: 'yes' })).status, 400);

    const on = await patch(admin, { is_partner: true, partner_since: 2024, partner_note: 'Ký thoả thuận thực tập.' });
    assert.equal(on.status, 200, JSON.stringify(on.data));
    let page = (await request(`/companies/${COMPANY_ID}`)).data.data;
    assert.equal(page.is_partner, 1);
    assert.equal(page.partner_since, 2024);
    assert.equal(page.partner_note, 'Ký thoả thuận thực tập.');
    // Trang chi tiết tin chỉ ghi "đã ký thoả thuận" khi công ty đúng là đối tác
    const { jobs } = (await request(`/jobs?company_id=${COMPANY_ID}`)).data.data;
    const jobPartner = async () => (await request(`/jobs/${jobs[0].id}`)).data.data.is_partner;
    assert.equal(await jobPartner(), 1);

    await patch(admin, { is_partner: false, partner_since: 2024, partner_note: 'bỏ' });
    page = (await request(`/companies/${COMPANY_ID}`)).data.data;
    assert.equal(page.is_partner, 0);
    assert.equal(page.partner_since, null, 'Tắt đối tác thì xoá năm ký');
    assert.equal(page.partner_note, null);
    assert.equal(await jobPartner(), 0);

    assert.equal((await request('/admin/companies/999999/partner', { method: 'PATCH', headers: auth(admin), body: JSON.stringify({ is_partner: true }) })).status, 404);
  });
});
