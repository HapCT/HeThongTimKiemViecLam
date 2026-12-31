// Sắp xếp danh sách tin và số tin đang mở hiển thị ở trang chủ
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, BASE_URL } = require('./helpers');
const { pool } = require('../config/db');

describe('=== DANH SÁCH TIN: SẮP XẾP VÀ SỐ TIN ĐANG MỞ ===', () => {
  after(() => pool.end());

  test('sort=deadline trả tin hạn gần nhất trước, không có tin hết hạn', async () => {
    const res = await request('/jobs?limit=50&sort=deadline');
    assert.strictEqual(res.status, 200);
    const deadlines = res.data.data.jobs.map((j) => j.deadline).filter(Boolean).map((d) => new Date(d).getTime());
    assert.ok(deadlines.length > 1);
    assert.deepStrictEqual(deadlines, [...deadlines].sort((a, b) => a - b));
    const today = new Date(new Date().toDateString()).getTime();
    assert.ok(deadlines.every((d) => d >= today - 24 * 60 * 60 * 1000), 'không được có tin đã hết hạn');
  });

  test('sort không hợp lệ thì về mặc định (mới nhất), không lỗi', async () => {
    const res = await request('/jobs?sort=deadline;DROP TABLE jobs');
    assert.strictEqual(res.status, 200);
    const created = res.data.data.jobs.map((j) => new Date(j.created_at).getTime());
    assert.deepStrictEqual(created, [...created].sort((a, b) => b - a));
  });

  test('Từ khoá chỉ có trong phần yêu cầu vẫn tìm ra tin', async () => {
    const res = await request('/jobs?limit=50&keyword=OWASP');
    assert.strictEqual(res.status, 200);
    const { jobs, pagination } = res.data.data;
    const details = await Promise.all(jobs.map(async (j) => (await request(`/jobs/${j.id}`)).data.data));
    const hit = details.find((j) => /OWASP/i.test(j.requirements));
    assert.ok(hit, 'phải có tin ghi OWASP ở phần yêu cầu');
    assert.ok(!/OWASP/i.test(`${hit.title} ${hit.description} ${hit.company_name}`), 'dữ liệu mẫu phải chỉ ghi ở phần yêu cầu');
    assert.strictEqual(pagination.total, jobs.length);
  });

  test('Danh sách không gửi nội dung dài, còn đủ các cột khác; phản hồi được nén', async () => {
    const [columns] = await pool.query('SHOW COLUMNS FROM jobs');
    const long = ['description', 'requirements', 'benefits'];
    const { jobs } = (await request('/jobs?limit=1')).data.data;
    assert.deepStrictEqual(columns.map((c) => c.Field).filter((f) => !(f in jobs[0])).sort(), [...long].sort());
    const company = (await request(`/companies/${jobs[0].company_id}`)).data.data;
    assert.ok(company.jobs.length > 0 && long.every((f) => !(f in company.jobs[0])));
    assert.ok((await request(`/jobs/${jobs[0].id}`)).data.data.description);
    const res = await fetch(`${BASE_URL}/jobs?limit=50`, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.strictEqual(res.headers.get('content-encoding'), 'gzip');
  });

  test('Tìm "thực tập" ra cả tin thực tập không ghi chữ đó, kèm từ khác thì vẫn lọc theo từ đó', async () => {
    const all = async (query) => (await request(`/jobs?limit=50&${query}`)).data.data;
    // Tin chỉ có tiếng Anh, đóng lại ngay khi xong để không đụng file test chạy song song
    const [[company]] = await pool.query('SELECT id FROM companies ORDER BY id LIMIT 1');
    const word = `Zebralang${Date.now()}`;
    const add = (title, type) => pool.query("INSERT INTO jobs (company_id, category_id, title, description, job_type, location, status) VALUES (?, 1, ?, 'English only post', ?, 'Hà Nội', 'approved')", [company.id, title, type]);
    const [intern] = await add(`${word} Trainee`, 'internship');
    const [full] = await add(`${word} Engineer`, 'full_time');
    try {
      for (const kw of ['thực tập', 'thuc tap', 'Thực tập sinh', 'intern'].map((k) => `${k} ${word}`)) {
        assert.deepStrictEqual((await all(`keyword=${encodeURIComponent(kw)}`)).jobs.map((j) => j.id), [intern.insertId], kw);
      }
      assert.strictEqual((await all(`keyword=${word}`)).jobs.length, 2);
      const found = (await all(`keyword=${encodeURIComponent('thực tập'.normalize('NFD'))}`)).jobs.map((j) => j.id);
      assert.ok(found.includes(intern.insertId) && !found.includes(full.insertId));
      assert.ok((await all('keyword=intern')).jobs.every((j) => j.job_type === 'internship'), 'không dính "international"');
      assert.strictEqual((await all('keyword=internal-zzz')).jobs.length, 0);
    } finally {
      await pool.query('DELETE FROM jobs WHERE id IN (?)', [[intern.insertId, full.insertId]]);
    }
  });

  test('Số tin của ngành và doanh nghiệp khớp với số tin đang mở', async () => {
    // Các file test khác chạy song song và tạo tin ở ngành 1 cho FPT (company 1) và MoMo (company 4), và nhập công ty thử (có source_url), nên bỏ các mục đó ra
    const jobs = (await request('/jobs?limit=50')).data.data.jobs;
    const categories = (await request('/categories')).data.data.filter((c) => c.id !== 1);
    const companies = (await request('/companies')).data.data.filter((c) => ![1, 4].includes(c.id) && !c.source_url);
    assert.ok(categories.length > 0 && companies.length > 0);

    for (const cat of categories) {
      const expected = jobs.filter((j) => j.category_id === cat.id).length;
      assert.strictEqual(Number(cat.job_count), expected, `ngành ${cat.name}`);
    }
    for (const comp of companies) {
      const expected = jobs.filter((j) => j.company_id === comp.id).length;
      assert.strictEqual(Number(comp.active_jobs_count), expected, `công ty ${comp.name}`);
    }
  });
});
