// Nhập tin từ API công khai: dùng dữ liệu mẫu, không gọi mạng. Tin thử đều thuộc ngành 1 vì jobs.test.js đếm tin các ngành khác. Công ty thử có key riêng, xoá sau khi chạy.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, login } = require('./helpers');
const { pool } = require('../config/db');
const { accountEmail, htmlToText, province, pick, fromSmartRecruiters, fromGreenhouse, saveCompany } = require('../services/jobImport');

const source = { key: `thu${Date.now()}`, api: 'smartrecruiters', id: 'ThuNghiem', name: 'Công ty Thử Nhập', industry: 'Thử nghiệm', website: 'https://example.com' };
const posting = (id, name, extra = {}) => ({
  id, name, postingUrl: `https://jobs.smartrecruiters.com/${source.key}/${id}`, releasedDate: '2026-12-01T02:00:00Z',
  location: { city: 'HCMC', address: 'Đường Cộng Hoà 364' }, function: { label: 'Information Technology' }, experienceLevel: { label: 'Internship' }, typeOfEmployment: { label: 'Full-time' },
  jobAd: { sections: {
    companyDescription: { text: '<p>Giới thiệu &amp; công ty</p>' },
    jobDescription: { text: '<ul><li>Viết <strong>Python</strong></li><li>Dùng C++ và Git</li></ul>' },
    qualifications: { text: '<p>Internship duration: 6 months, 4 days/week</p>' },
    additionalInformation: { text: '<p>Liên hệ an.nguyen@congty.com hoặc 0912 345 678</p>' }
  } }, ...extra
});

describe('Nhập tin tuyển dụng từ API công khai', () => {
  after(async () => {
    await pool.query('DELETE FROM users WHERE email = ?', [accountEmail(source)]);
    await pool.end();
  });

  test('HTML thành chữ thuần: giữ gạch đầu dòng, bỏ mã, ẩn email và điện thoại', () => {
    assert.strictEqual(htmlToText('<p>A&nbsp;&amp;&#xa0;B</p><ul><li>một</li><li>hai</li></ul><script>alert(1)</script>'), 'A & B\n\n- một\n- hai');
    const hidden = htmlToText('Gọi +84 912 345 678 hoặc a.b@c.vn, lương 15.000.000, từ 2026-12-30');
    assert.ok(!/912|a\.b@/.test(hidden));
    assert.ok(hidden.includes('15.000.000') && hidden.includes('2026-12-30'));
  });

  test('Đổi tin SmartRecruiters và Greenhouse sang đúng cột', () => {
    const j = fromSmartRecruiters(source, posting('1', 'Software Intern'));
    assert.deepStrictEqual([j.job_type, j.location, j.category, j.duration_months, j.sessions_per_week], ['internship', 'TP. Hồ Chí Minh', 'Công nghệ thông tin', 6, 4]);
    assert.deepStrictEqual(j.skills, ['Python', 'C++', 'Git']);
    assert.strictEqual(j.company_description, 'Giới thiệu & công ty');
    assert.ok(!j.benefits.includes('an.nguyen'));
    const g = fromGreenhouse(source, { absolute_url: 'https://x/1', title: 'Accountant', location: { name: 'Hanoi, Vietnam' }, first_published: '2026-12-01T00:00:00Z',
      content: '&lt;div class=&quot;content-intro&quot;&gt;&lt;p&gt;Về công ty&lt;/p&gt;&lt;/div&gt;&lt;p&gt;Mô tả&lt;/p&gt;' });
    assert.deepStrictEqual([g.company_description, g.description, g.location, g.category, g.job_type], ['Về công ty', 'Mô tả', 'Hà Nội', 'Kinh tế - Tài chính', 'full_time']);
    const category = (title, label = 'Engineering') => fromSmartRecruiters(source, posting('9', title, { function: { label } })).category;
    assert.strictEqual(category('Mechanical Design Engineering Intern'), 'Kỹ thuật - Cơ điện tử');
    assert.strictEqual(category('Junior Infrastructure Engineer'), 'Công nghệ thông tin');
    assert.strictEqual(category('MEP Engineer - Building and Infrastructure'), 'Kỹ thuật - Cơ điện tử');
    assert.strictEqual(category('HRBP Assistant Intern'), 'Hành chính - Nhân sự');
    assert.strictEqual(category('Graphic Designer'), 'Thiết kế đồ họa & UI/UX');
    assert.strictEqual(province('Đại Từ, Thái Nguyên'), 'Thái Nguyên');
  });

  test('Chọn tin: thực tập trước, bỏ tin quản lý, đúng giới hạn', () => {
    const items = ['Senior Engineer', 'Technician', 'HR Manager', 'Lab Intern', 'Fresher Tester'].map((title) => ({ title, posted: '2026-12-01' }));
    assert.deepStrictEqual(pick(items, 10).map((i) => i.title), ['Lab Intern', 'Fresher Tester', 'Technician']);
    assert.strictEqual(pick(items, 1).length, 1);
  });

  test('Ghi vào CSDL: chạy lại không trùng, tin gỡ ở nguồn thì đóng, bản doanh nghiệp tự sửa được giữ', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 4);
    const make = (id, name) => fromSmartRecruiters(source, posting(id, name));
    const jobs = [make('1', 'Software Intern'), make('2', 'Tester'), make('3', 'Data Entry')];
    const urls = jobs.map((j) => j.source_url);
    const save = (list, openUrls) => saveCompany(pool, source, { jobs: list, openUrls, passwordHash });
    assert.deepStrictEqual(await save(jobs, urls), { created: 3, updated: 0, closed: 0 });
    assert.deepStrictEqual(await save(jobs, urls), { created: 0, updated: 3, closed: 0 });

    // Công ty đăng nhập được, thấy tin của mình; sinh viên nộp đơn thì công ty nhận được
    const token = await login(accountEmail(source), 'Password123!');
    const headers = { Authorization: `Bearer ${token}` };
    const mine = async () => (await request('/jobs/company/my-jobs', { headers })).data.data;
    const list = await mine();
    assert.strictEqual(list.length, 3);
    const id = (title) => list.find((j) => j.title === title).id;
    const detail = (await request(`/jobs/${id('Software Intern')}`)).data.data;
    assert.strictEqual(detail.source_url, urls[0]);

    await pool.query("UPDATE jobs SET status = 'pending', title = 'Công ty tự sửa' WHERE id = ?", [id('Data Entry')]);
    assert.strictEqual((await save([jobs[0], jobs[2]], [urls[0], urls[2]])).closed, 1);
    const [rows] = await pool.query('SELECT title, status FROM jobs WHERE source_url IN (?) ORDER BY source_url', [urls]);
    assert.deepStrictEqual(rows.map((r) => [r.title, r.status]), [['Software Intern', 'approved'], ['Tester', 'closed'], ['Công ty tự sửa', 'pending']]);

    // Nguồn trả danh sách rỗng (lỗi tạm thời) thì không đóng hết tin
    assert.strictEqual((await save([], [])).closed, 0);
  });
});
