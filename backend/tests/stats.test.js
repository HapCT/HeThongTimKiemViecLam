// Thống kê theo tuần cho biểu đồ (doanh nghiệp, admin)
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, login } = require('./helpers');
const { pool } = require('../config/db');
const { parseWeeks, buildWeeks, countByWeek } = require('../services/weekBuckets');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);

describe('=== THỐNG KÊ THEO TUẦN ===', () => {
  after(() => pool.end());

  describe('1. Chia tuần', () => {
    test('Chỉ nhận 4/8/12 tuần, giá trị khác về 8', () => {
      assert.equal(parseWeeks('4'), 4);
      assert.equal(parseWeeks('12'), 12);
      assert.equal(parseWeeks('5'), 8);
      assert.equal(parseWeeks('abc'), 8);
      assert.equal(parseWeeks(undefined), 8);
    });

    test('Tuần bắt đầu thứ Hai, tuần hiện tại ở cuối, đủ số tuần', () => {
      const now = new Date(2026, 11, 3, 15, 0); // thứ Năm 03/12/2026
      const list = buildWeeks(4, now);
      assert.deepEqual(list.map((w) => w.key), ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
      assert.ok(list.every((w) => w.start.getDay() === 1));
    });

    test('Đếm đúng tuần, kể cả Chủ nhật cuối tuần; ngoài khoảng thì bỏ; tuần trống là 0', () => {
      const list = buildWeeks(4, new Date(2026, 11, 3));
      const rows = countByWeek(list, {
        a: [new Date(2026, 10, 30, 0, 5), new Date(2026, 11, 6, 23, 59), new Date(2026, 10, 15, 12), new Date(2026, 9, 1)],
        b: []
      });
      assert.deepEqual(rows.map((r) => r.a), [1, 0, 0, 2]); // 15/11 là Chủ nhật của tuần 09/11
      assert.deepEqual(rows.map((r) => r.b), [0, 0, 0, 0]);
    });
  });

  describe('2. API doanh nghiệp', () => {
    let fptToken, viettelToken, candToken;
    before(async () => {
      [fptToken, viettelToken, candToken] = await Promise.all([
        login('hr@fpt.com'), login('hr@viettel.com.vn'), login('phamhuyanh44@gmail.com')
      ]);
    });

    test('Khách 401, sinh viên 403', async () => {
      assert.equal((await request('/stats/company/trends')).status, 401);
      assert.equal((await request('/stats/company/trends', { headers: auth(candToken) })).status, 403);
    });

    test('Số tuần theo tham số; tổng theo tuần bằng bậc đầu phễu; phễu không tăng dần', async () => {
      for (const [q, expected] of [['', 8], ['?weeks=12', 12], ['?weeks=4', 4], ['?weeks=99', 8]]) {
        const res = await request(`/stats/company/trends${q}`, { headers: auth(fptToken) });
        assert.equal(res.status, 200);
        assert.equal(res.data.data.weeks, expected);
        assert.equal(res.data.data.applicationsByWeek.length, expected);
      }
      const { data } = (await request('/stats/company/trends?weeks=12', { headers: auth(fptToken) })).data;
      assert.equal(sum(data.applicationsByWeek, 'applications'), data.funnel[0].count);
      const counts = data.funnel.map((s) => s.count);
      for (let i = 1; i < counts.length; i++) assert.ok(counts[i] <= counts[i - 1], `phễu bậc ${i}`);
      assert.equal(data.funnel[0].share, data.funnel[0].count ? 100 : null);
    });

    test('Chỉ tính dữ liệu của chính doanh nghiệp (đối chiếu CSDL với Viettel)', async () => {
      const { data } = (await request('/stats/company/trends?weeks=12', { headers: auth(viettelToken) })).data;
      const [[{ n }]] = await pool.query(
        `SELECT COUNT(*) AS n FROM applications a JOIN jobs j ON j.id = a.job_id
         WHERE j.company_id = 2 AND a.applied_at >= ?`,
        [data.from]
      );
      assert.equal(data.funnel[0].count, Number(n));
      const [viettelJobs] = await pool.query('SELECT id FROM jobs WHERE company_id = 2 AND is_deleted = 0');
      assert.deepEqual(data.jobs.map((j) => j.id).sort(), viettelJobs.map((j) => j.id).sort());
    });

    test('Tỉ lệ nộp = tổng hồ sơ / lượt xem (cùng tính từ khi đăng tin)', async () => {
      const { data } = (await request('/stats/company/trends', { headers: auth(viettelToken) })).data;
      for (const job of data.jobs) {
        if (job.view_count > 0) {
          assert.equal(job.apply_rate, Math.round((job.applications_all_time / job.view_count) * 1000) / 10);
        }
        assert.ok(job.applications <= job.applications_all_time);
      }
    });
  });

  describe('3. API admin', () => {
    let adminToken, fptToken;
    before(async () => {
      [adminToken, fptToken] = await Promise.all([login('admin@utehy.edu.vn'), login('hr@fpt.com')]);
    });

    test('Doanh nghiệp 403', async () => {
      assert.equal((await request('/stats/admin/trends', { headers: auth(fptToken) })).status, 403);
    });

    test('Số liệu khớp nhau: tin theo tuần = tổng theo ngành = tổng tin; tỉ lệ duyệt 0–100', async () => {
      const res = await request('/stats/admin/trends?weeks=12', { headers: auth(adminToken) });
      assert.equal(res.status, 200);
      const { data } = res.data;
      assert.equal(data.signupsByWeek.length, 12);
      // 12 tuần tính từ thứ Hai của tuần cách đây 11 tuần (~78–84 ngày): seed có ít nhất 4 sinh viên trong khoảng này
      assert.ok(sum(data.signupsByWeek, 'candidates') >= 4);
      assert.ok(sum(data.signupsByWeek, 'companies') >= 4);
      assert.equal(sum(data.jobsByWeek, 'jobs'), data.review.total);
      assert.equal(data.topCategories.reduce((s, c) => s + c.count, 0), data.review.total);
      const counts = data.topCategories.map((c) => c.count);
      assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
      assert.ok(data.review.approval_rate === null || (data.review.approval_rate >= 0 && data.review.approval_rate <= 100));
    });
  });
});
