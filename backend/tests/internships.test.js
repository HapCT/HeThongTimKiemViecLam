// Theo dõi thực tập sau trúng tuyển: xác nhận, nhật ký, báo cáo, đánh giá, chấm điểm.
// Tự tạo tin và sinh viên riêng để không đụng dữ liệu của các file test chạy song song.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, login, BASE_URL } = require('./helpers');
const { pool } = require('../config/db');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const stamp = Date.now();
const REPORT_DIR = path.join(__dirname, '..', 'uploads', 'reports');
const PDF = Buffer.from('%PDF-1.4\n%%EOF');

describe('=== THEO DÕI THỰC TẬP ===', () => {
  let company, otherCompany, admin;
  const send = (method, url, token, body) => request(url, { method, headers: auth(token), body: body === undefined ? undefined : JSON.stringify(body) });
  const get = (url, token) => request(url, { headers: auth(token) });
  const detail = async (id, token) => (await get(`/internships/${id}`, token)).data.data;
  const ok = (res, status = 200) => { assert.strictEqual(res.status, status, JSON.stringify(res.data)); return res.data; };

  async function newStudent(name) {
    const res = ok(await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: `tt.${name}.${stamp}@utehy.edu.vn`, password: 'Password123!', role: 'candidate', fullName: `Thực tập ${name}` })
    }), 201);
    const token = res.data.token;
    const cv = ok(await send('POST', '/candidates/cvs', token, { title: 'CV', content: { summary: 'x' } }), 201);
    return { token, cvId: cv.data.id };
  }

  async function newJob(extra = {}) {
    const job = ok(await send('POST', '/jobs', company, {
      title: `Tin theo dõi thực tập ${stamp}`, category_id: 1, job_type: 'internship', location: 'Hưng Yên',
      description: 'Mô tả công việc kiểm thử.', deadline: '2099-12-31', duration_months: 2, ...extra
    }), 201).data.id;
    ok(await send('PATCH', `/admin/jobs/${job}/review`, admin, { status: 'approved' }));
    return job;
  }

  // Nộp hồ sơ rồi cho trúng tuyển; trả về id đơn
  async function hire(student, jobId) {
    const app = ok(await send('POST', '/applications', student.token, { job_id: jobId, cv_id: student.cvId }), 201).data.id;
    ok(await send('PATCH', `/applications/${app}/status`, company, { status: 'viewed' }));
    ok(await send('PATCH', `/applications/${app}/status`, company, { status: 'accepted' }));
    return app;
  }

  const internshipOf = async (applicationId) => (await pool.query('SELECT * FROM internships WHERE application_id = ?', [applicationId]))[0][0];
  const today = async () => (await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d"))[0][0].d;
  // Lùi kỳ thực tập về quá khứ để có nhiều tuần đã qua
  const shiftBack = (id, days) => pool.query('UPDATE internships SET start_date = DATE_SUB(start_date, INTERVAL ? DAY), end_date = DATE_SUB(end_date, INTERVAL ? DAY) WHERE id = ?', [days, days, id]);

  async function activeInternship(name, extra) {
    const student = await newStudent(name);
    const id = (await internshipOf(await hire(student, await newJob(extra)))).id;
    ok(await send('POST', `/internships/${id}/confirm`, student.token, { start_date: await today() }));
    return { student, id };
  }

  async function sendReport(id, token, { name = 'bao-cao.pdf', type = 'application/pdf', body = PDF } = {}) {
    const form = new FormData();
    form.append('file', new Blob([body], { type }), name);
    const res = await fetch(`${BASE_URL}/internships/${id}/report`, { method: 'POST', headers: auth(token), body: form });
    return { status: res.status, data: await res.json() };
  }

  before(async () => {
    [company, otherCompany, admin] = await Promise.all([login('hr@fpt.com'), login('hr@viettel.com.vn'), login('admin@utehy.edu.vn')]);
  });
  after(async () => {
    // Bỏ các tệp báo cáo do test tạo ra (thư mục uploads dùng chung với bản đang phát triển)
    const [rows] = await pool.query("SELECT report_url FROM internships WHERE report_url LIKE 'REPORT\\_%'");
    for (const r of rows) fs.rmSync(path.join(REPORT_DIR, r.report_url), { force: true });
    await pool.end();
  });

  test('Trúng tuyển tin thực tập mở kỳ chờ xác nhận và báo sinh viên; tin toàn thời gian thì không', async () => {
    const student = await newStudent('mo');
    const app = await hire(student, await newJob());
    const row = await internshipOf(app);
    assert.strictEqual(row.status, 'pending');
    const notes = (await get('/notifications', student.token)).data.data;
    assert.ok(notes.some((n) => n.type === 'internship' && n.ref_id === row.id));
    const mine = (await get('/applications/my-applications', student.token)).data.data[0];
    assert.strictEqual(mine.internship_id, row.id);
    assert.strictEqual(mine.internship_status, 'pending');

    const fullTime = await hire(student, await newJob({ job_type: 'full_time', duration_months: undefined }));
    assert.strictEqual(await internshipOf(fullTime), undefined);
  });

  test('Xác nhận: tính ngày kết thúc, chỉ một kỳ đang diễn ra kể cả khi bấm hai nơi cùng lúc', async () => {
    const student = await newStudent('mot');
    const ids = [];
    for (let i = 0; i < 2; i++) ids.push((await internshipOf(await hire(student, await newJob()))).id);
    const start = await today();
    const results = await Promise.all(ids.map((id) => send('POST', `/internships/${id}/confirm`, student.token, { start_date: start })));
    assert.deepStrictEqual(results.map((r) => r.status).sort(), [200, 409]);

    const wonIndex = results.findIndex((r) => r.status === 200);
    const row = await detail(ids[wonIndex], student.token);
    const [[{ expected }]] = await pool.query("SELECT DATE_FORMAT(DATE_SUB(DATE_ADD(?, INTERVAL 2 MONTH), INTERVAL 1 DAY), '%Y-%m-%d') AS expected", [start]);
    assert.strictEqual(row.start_date, start);
    assert.strictEqual(row.end_date, expected);
    assert.strictEqual(row.current_week, 1);
    assert.strictEqual(row.missing_logs, 0);

    const lost = ids[1 - wonIndex];
    ok(await send('POST', `/internships/${lost}/decline`, student.token));
    assert.strictEqual((await send('POST', `/internships/${lost}/confirm`, student.token, { start_date: start })).status, 409);
  });

  test('Xác nhận: tin không ghi thời lượng thì phải nhập; ngày bắt đầu phải hợp lý', async () => {
    const student = await newStudent('thang');
    const id = (await internshipOf(await hire(student, await newJob({ duration_months: undefined })))).id;
    const confirm = (body) => send('POST', `/internships/${id}/confirm`, student.token, body);
    assert.strictEqual((await confirm({ start_date: await today() })).status, 400);
    assert.strictEqual((await confirm({ start_date: '2001-01-01', duration_months: 3 })).status, 400);
    assert.strictEqual((await confirm({ start_date: '2099-01-01', duration_months: 3 })).status, 400);
    assert.strictEqual((await confirm({ start_date: '2026-02-31', duration_months: 3 })).status, 400);
    ok(await confirm({ start_date: await today(), duration_months: 3 }));
  });

  test('Phân quyền: người ngoài nhận 404, sai vai trò nhận 403, khách nhận 401', async () => {
    const { student, id } = await activeInternship('quyen');
    const stranger = await newStudent('la');
    ok(await sendReport(id, student.token));
    assert.strictEqual((await request(`/internships/${id}`)).status, 401);
    for (const token of [stranger.token, otherCompany]) {
      assert.strictEqual((await get(`/internships/${id}`, token)).status, 404);
      assert.strictEqual((await fetch(`${BASE_URL}/internships/${id}/report`, { headers: auth(token) })).status, 404);
      const list = (await get('/internships?limit=100', token)).data.data;
      assert.ok(!list.some((i) => i.id === id));
    }
    assert.strictEqual((await send('PUT', `/internships/${id}/logs/1`, stranger.token, { content: 'x' })).status, 404);
    assert.strictEqual((await send('PUT', `/internships/${id}/company-evaluation`, otherCompany, { score: 5, comment: 'x' })).status, 404);
    assert.strictEqual((await send('PUT', `/internships/${id}/company-evaluation`, student.token, { score: 10, comment: 'x' })).status, 403);
    assert.strictEqual((await send('POST', `/internships/${id}/grade`, company, { score: 10 })).status, 403);
    assert.strictEqual((await send('POST', `/internships/${id}/stop`, student.token, { reason: 'x' })).status, 403);

    const before = fs.readdirSync(REPORT_DIR).length;
    assert.strictEqual((await sendReport(id, stranger.token)).status, 404);
    assert.ok(fs.readdirSync(REPORT_DIR).length <= before, 'tệp của người không có quyền phải bị xoá');
    assert.strictEqual((await fetch(`${BASE_URL.replace(/\/api$/, '')}/uploads/reports/x.pdf`)).status, 404);
  });

  test('Nhật ký: không viết trước tuần, đếm tuần thiếu, có nhận xét thì khoá', async () => {
    const { student, id } = await activeInternship('nhatky');
    const log = (week, content) => send('PUT', `/internships/${id}/logs/${week}`, student.token, { content });
    ok(await log(1, 'Tuần đầu'));
    assert.strictEqual((await log(2, 'Sớm')).status, 409);
    await shiftBack(id, 15); // đang ở tuần 3, đã qua hẳn tuần 1 và 2
    let row = await detail(id, student.token);
    assert.strictEqual(row.current_week, 3);
    assert.strictEqual(row.missing_logs, 1);
    ok(await log(2, 'Viết bù'));
    ok(await log(2, 'Viết bù, đã sửa'));
    for (const week of [0, 1.5, 'abc', 99]) assert.strictEqual((await log(week, 'x')).status, 400, String(week));
    assert.strictEqual((await log(3, '   ')).status, 400);

    const feedback = (token, week, text) => send('PATCH', `/internships/${id}/logs/${week}/feedback`, token, { feedback: text });
    ok(await feedback(company, 2, 'Tốt'));
    ok(await feedback(admin, 2, 'Khoa đã xem'));
    assert.strictEqual((await feedback(company, 3, 'Chưa có')).status, 404);
    assert.strictEqual((await log(2, 'Sửa sau nhận xét')).status, 409);

    row = await detail(id, student.token);
    assert.strictEqual(row.missing_logs, 0);
    assert.deepStrictEqual(row.logs.map((l) => [l.week_no, l.content, l.company_feedback, l.faculty_feedback]),
      [[1, 'Tuần đầu', null, null], [2, 'Viết bù, đã sửa', 'Tốt', 'Khoa đã xem']]);
  });

  test('Hết kỳ: tuần cuối lẻ ngày cũng được tính, vẫn viết bù được', async () => {
    const { student, id } = await activeInternship('hetky');
    await shiftBack(id, 70);
    const row = await detail(id, student.token);
    assert.strictEqual(row.current_week, row.total_weeks);
    assert.strictEqual(row.missing_logs, row.total_weeks);
    ok(await send('PUT', `/internships/${id}/logs/${row.total_weeks}`, student.token, { content: 'Tuần cuối' }));
  });

  test('Chưa tới ngày bắt đầu thì chưa viết nhật ký, nộp báo cáo hay đánh giá', async () => {
    const { student, id } = await activeInternship('chuatoi');
    await shiftBack(id, -10);
    assert.strictEqual((await detail(id, student.token)).current_week, 0);
    assert.strictEqual((await send('PUT', `/internships/${id}/logs/1`, student.token, { content: 'x' })).status, 409);
    assert.strictEqual((await sendReport(id, student.token)).status, 409);
    assert.strictEqual((await send('PUT', `/internships/${id}/company-evaluation`, company, { score: 8, comment: 'x' })).status, 409);
  });

  test('Báo cáo: chặn sai loại và quá cỡ, nộp lại thay tệp cũ, giữ tên tiếng Việt', async () => {
    const { student, id } = await activeInternship('baocao');
    assert.strictEqual((await sendReport(id, student.token, { name: 'a.exe', type: 'application/octet-stream' })).status, 400);
    assert.strictEqual((await sendReport(id, student.token, { name: 'a.pdf', type: 'text/html' })).status, 400);
    assert.strictEqual((await sendReport(id, student.token, { body: Buffer.alloc(10 * 1024 * 1024 + 1) })).status, 400);
    assert.strictEqual((await fetch(`${BASE_URL}/internships/${id}/report`, { headers: auth(company) })).status, 404);

    const stored = async () => (await pool.query('SELECT report_url FROM internships WHERE id = ?', [id]))[0][0].report_url;
    ok(await sendReport(id, student.token));
    const first = await stored();
    ok(await sendReport(id, student.token, { name: 'Báo cáo thực tập.pdf' }));
    assert.ok(!fs.existsSync(path.join(REPORT_DIR, first)));
    assert.ok(fs.existsSync(path.join(REPORT_DIR, await stored())));

    const row = await detail(id, company);
    assert.strictEqual(row.report_name, 'Báo cáo thực tập.pdf');
    assert.strictEqual(row.report_url, undefined);
    for (const token of [student.token, company, admin]) {
      const res = await fetch(`${BASE_URL}/internships/${id}/report`, { headers: auth(token) });
      assert.strictEqual(res.status, 200);
      assert.ok(Buffer.from(await res.arrayBuffer()).equals(PDF));
    }
  });

  test('Chấm điểm: đủ báo cáo và đánh giá mới chấm; sinh viên không thấy điểm trước khi kết thúc', async () => {
    const { student, id } = await activeInternship('cham');
    const grade = (body) => send('POST', `/internships/${id}/grade`, admin, body);
    const evaluate = (body) => send('PUT', `/internships/${id}/company-evaluation`, company, body);
    assert.match((await grade({ score: 8 })).data.message, /báo cáo/);
    ok(await sendReport(id, student.token));
    assert.match((await grade({ score: 8 })).data.message, /Doanh nghiệp/);
    for (const score of [-1, 10.5, 7.3, null, '8']) assert.strictEqual((await evaluate({ score, comment: 'x' })).status, 400, String(score));
    ok(await evaluate({ score: 8, comment: 'Ổn' }));
    ok(await evaluate({ score: 8.5, comment: 'Tốt' }));

    let row = await detail(id, student.token);
    assert.ok(row.company_evaluated_at);
    assert.strictEqual(row.company_score, null);
    assert.strictEqual(row.company_comment, null);
    const inList = (await get('/internships', student.token)).data.data[0];
    assert.strictEqual(inList.company_score, null);

    ok(await grade({ score: 9 }));
    row = await detail(id, student.token);
    assert.deepStrictEqual([row.status, row.company_score, row.company_comment, row.faculty_score], ['completed', 8.5, 'Tốt', 9]);

    assert.strictEqual((await evaluate({ score: 1, comment: 'x' })).status, 409);
    assert.strictEqual((await grade({ score: 1 })).status, 409);
    assert.strictEqual((await sendReport(id, student.token)).status, 409);
    assert.strictEqual((await send('PUT', `/internships/${id}/logs/1`, student.token, { content: 'x' })).status, 409);
  });

  test('Khoa dừng kỳ: bắt buộc lý do, sau đó sinh viên xác nhận được nơi khác', async () => {
    const { student, id } = await activeInternship('dung');
    const other = (await internshipOf(await hire(student, await newJob()))).id;
    assert.strictEqual((await send('POST', `/internships/${id}/stop`, admin, { reason: ' ' })).status, 400);
    ok(await send('POST', `/internships/${id}/stop`, admin, { reason: 'Công ty giải thể nhóm' }));
    assert.strictEqual((await detail(id, student.token)).stop_reason, 'Công ty giải thể nhóm');
    ok(await send('POST', `/internships/${other}/confirm`, student.token, { start_date: await today() }));
  });

  test('Danh sách của Khoa: lọc trạng thái, tìm tên, phân trang và số đếm khớp nhau', async () => {
    await activeInternship('timkiem');
    const search = `keyword=${encodeURIComponent('Thực tập timkiem')}`;
    const all = (await get(`/internships?${search}`, admin)).data;
    assert.strictEqual(all.pagination.total, 1);
    assert.strictEqual(all.counts.active, 1);
    assert.strictEqual((await get(`/internships?${search}&status=completed`, admin)).data.data.length, 0);
    assert.strictEqual((await get('/internships?keyword=%25', admin)).data.pagination.total, 0);
    const paged = (await get('/internships?limit=2&page=1', admin)).data;
    assert.strictEqual(paged.data.length, 2);
    assert.ok(paged.pagination.total > 2);
  });
});
