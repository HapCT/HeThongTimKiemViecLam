// Sắp xếp danh sách tin và số tin đang mở hiển thị ở trang chủ
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

describe('=== DANH SÁCH TIN: SẮP XẾP VÀ SỐ TIN ĐANG MỞ ===', () => {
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
    const hit = jobs.find((j) => /OWASP/i.test(j.requirements));
    assert.ok(hit, 'phải có tin ghi OWASP ở phần yêu cầu');
    assert.ok(!/OWASP/i.test(`${hit.title} ${hit.description} ${hit.company_name}`), 'dữ liệu mẫu phải chỉ ghi ở phần yêu cầu');
    assert.strictEqual(pagination.total, jobs.length);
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
