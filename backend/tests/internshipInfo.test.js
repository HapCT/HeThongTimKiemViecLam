// Thông tin thực tập và nhãn kỹ năng của tin tuyển dụng.
// Tin đăng bằng FPT, ngành 1: jobs.test.js chạy song song và bỏ hai mục này khi đếm tin.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, login } = require('./helpers');
const { buildJobText } = require('../services/cvMatchService');
const { matchedSkills } = require('../services/profileReviewService');
const { pool } = require('../config/db');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const stamp = Date.now();

describe('=== THÔNG TIN THỰC TẬP VÀ KỸ NĂNG ===', () => {
  let company, admin;
  const send = (method, path, token, body) => request(path, { method, headers: auth(token), body: JSON.stringify(body) });
  const base = {
    title: `Tin thực tập ${stamp}`, category_id: 1, job_type: 'internship', location: 'Hưng Yên',
    description: 'Mô tả công việc kiểm thử.', deadline: '2099-12-31'
  };
  const info = { duration_months: 3, start_date: '2099-02-01', sessions_per_week: 8, supports_report: true, skills: ['React', 'C++'] };
  const create = async (extra) => {
    const res = await send('POST', '/jobs', company, { ...base, ...extra });
    assert.strictEqual(res.status, 201, JSON.stringify(res.data));
    return res.data.data.id;
  };
  const read = async (id) => (await request(`/jobs/${id}`, { headers: auth(company) })).data.data;

  before(async () => {
    company = await login('hr@fpt.com');
    admin = await login('admin@utehy.edu.vn');
  });
  after(() => pool.end());

  test('Tạo tin: lưu đủ 5 trường, kỹ năng bỏ khoảng trắng thừa và mục trùng', async () => {
    const job = await read(await create({ ...info, skills: [' React ', 'react', 'Spring   Boot', '', 'C++'] }));
    assert.strictEqual(job.duration_months, 3);
    assert.strictEqual(job.sessions_per_week, 8);
    assert.strictEqual(job.supports_report, 1);
    assert.strictEqual(new Date(job.start_date).toLocaleDateString('en-CA'), '2099-02-01');
    assert.deepStrictEqual(job.skills, ['React', 'Spring Boot', 'C++']);
  });

  test('Không gửi trường mới thì vẫn đăng được (app cũ), các trường để trống', async () => {
    const job = await read(await create({}));
    for (const f of Object.keys(info)) assert.strictEqual(job[f], null, f);
  });

  test('Sửa tin: không gửi thì giữ nguyên, gửi null hoặc danh sách rỗng thì xoá trống', async () => {
    const id = await create(info);
    assert.strictEqual((await send('PUT', `/jobs/${id}`, company, { title: `${base.title} sửa` })).status, 200);
    let job = await read(id);
    assert.strictEqual(job.duration_months, 3);
    assert.deepStrictEqual(job.skills, ['React', 'C++']);

    assert.strictEqual((await send('PUT', `/jobs/${id}`, company, { start_date: null, supports_report: false, skills: [] })).status, 200);
    job = await read(id);
    assert.strictEqual(job.start_date, null);
    assert.strictEqual(job.supports_report, 0);
    assert.strictEqual(job.skills, null);
    assert.strictEqual(job.sessions_per_week, 8);
  });

  test('Đổi sang loại khác thực tập thì xoá thông tin thực tập, giữ kỹ năng', async () => {
    const id = await create(info);
    assert.strictEqual((await send('PUT', `/jobs/${id}`, company, { job_type: 'full_time', duration_months: 5 })).status, 200);
    const job = await read(id);
    for (const f of ['duration_months', 'start_date', 'sessions_per_week', 'supports_report']) assert.strictEqual(job[f], null, f);
    assert.deepStrictEqual(job.skills, ['React', 'C++']);

    const fullTime = await read(await create({ ...info, job_type: 'part_time' }));
    assert.strictEqual(fullTime.duration_months, null);
  });

  test('Giá trị sai bị từ chối 400', async () => {
    for (const bad of [
      { duration_months: 0 }, { duration_months: 13 }, { duration_months: 2.5 }, { duration_months: 'abc' },
      { sessions_per_week: 13 }, { start_date: '01/02/2099' }, { start_date: '2099-02-30' }, { supports_report: 'có' },
      { skills: 'React' }, { skills: ['x'.repeat(41)] }, { skills: Array.from({ length: 9 }, (_, i) => `Kỹ năng ${i}`) }
    ]) {
      const res = await send('POST', '/jobs', company, { ...base, ...bad });
      assert.strictEqual(res.status, 400, JSON.stringify(bad));
    }
  });

  test('Từ khoá tìm cả trong kỹ năng, không phân biệt hoa thường; lọc thời lượng và hỗ trợ báo cáo', async () => {
    const skill = `Kynang${stamp}`;
    const id = await create({ ...info, duration_months: 3, skills: [skill] });
    const old = await create({ skills: [skill] }); // không ghi thời lượng
    for (const j of [id, old]) assert.strictEqual((await send('PATCH', `/admin/jobs/${j}/review`, admin, { status: 'approved' })).status, 200);
    const find = async (query) => (await request(`/jobs?limit=50&keyword=${skill.toLowerCase()}${query}`)).data.data.jobs.map((j) => j.id).sort((a, b) => a - b);

    assert.deepStrictEqual(await find(''), [id, old]);
    assert.deepStrictEqual(await find('&max_duration=3'), [id]);
    assert.deepStrictEqual(await find('&max_duration=2'), []);
    assert.deepStrictEqual(await find('&supports_report=1'), [id]);
    assert.deepStrictEqual(await find('&max_duration=abc'), [id, old]);
  });

  test('AI đọc kỹ năng của tin; tin không ghi kỹ năng thì nội dung chấm không đổi', () => {
    const job = { title: 'Tin', job_type: 'internship', requirements: 'Chăm chỉ' };
    const before = buildJobText(job);
    assert.strictEqual(buildJobText({ ...job, skills: null }), before);
    assert.strictEqual(buildJobText({ ...job, skills: ['React', 'Git'] }), `${before}\nKỹ năng cần có: React, Git`);
    assert.deepStrictEqual(matchedSkills({ title: 'Tin', skills: ['React'] }, ['ReactJS', 'Java']), ['ReactJS']);
  });
});
