// Dời ngày dữ liệu mẫu. Mọi thay đổi nằm trong giao dịch và được hoàn tác, không ảnh hưởng file test khác.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { pool } = require('../config/db');
const { shiftDemoDates } = require('../services/demoDates');

describe('=== DỜI NGÀY DỮ LIỆU MẪU ===', () => {
  after(() => pool.end());

  test('Vừa seed thì không dời; để cũ 40 ngày thì dời đúng 40 ngày, tin nhập và dòng mới giữ nguyên', async () => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const read = async () => {
        const [jobs] = await conn.query('SELECT id, DATE_FORMAT(deadline, "%Y-%m-%d") AS d, DATE_FORMAT(created_at, "%Y-%m-%d") AS c FROM jobs WHERE id <= 12 ORDER BY id');
        const [interviews] = await conn.query('SELECT id, CAST(scheduled_at AS CHAR) AS s FROM interviews WHERE id <= 2 ORDER BY id');
        const [notes] = await conn.query("SELECT id, body FROM notifications WHERE body LIKE '%lúc 09:30 ngày%' ORDER BY id LIMIT 1");
        return { jobs, interviews, notes };
      };
      assert.equal((await shiftDemoDates(conn)).days, 0, 'JOB_1_AGE_DAYS phải khớp POSTED_DAYS_AGO[1] trong seed.js');
      const fresh = await read();
      assert.equal(fresh.notes.length, 1);

      const old = 40;
      await conn.query('UPDATE jobs SET created_at = created_at - INTERVAL ? DAY, deadline = deadline - INTERVAL ? DAY WHERE id <= 12', [old, old]);
      await conn.query('UPDATE interviews SET created_at = created_at - INTERVAL ? DAY, scheduled_at = scheduled_at - INTERVAL ? DAY WHERE id <= 2', [old, old]);
      const [y, m, d] = fresh.interviews[0].s.slice(0, 10).split('-').map(Number);
      const before = new Date(y, m - 1, d - old);
      const vi = `${String(before.getDate()).padStart(2, '0')}/${String(before.getMonth() + 1).padStart(2, '0')}/${before.getFullYear()}`;
      await conn.query("UPDATE notifications SET created_at = created_at - INTERVAL ? DAY, body = REGEXP_REPLACE(body, '[0-9]{2}/[0-9]{2}/[0-9]{4}', ?) WHERE id = ?", [old, vi, fresh.notes[0].id]);
      const [imported] = await conn.query("INSERT INTO jobs (company_id, title, description, job_type, location, status, source_url, deadline, created_at) VALUES (1, 'Tin nhập', 'x', 'internship', 'Hà Nội', 'approved', 'https://example.test/demo-dates', '2020-01-01', '2020-01-01')");
      const [recent] = await conn.query("INSERT INTO jobs (company_id, title, description, job_type, location, status, deadline) VALUES (1, 'Tin mới đăng', 'x', 'internship', 'Hà Nội', 'pending', '2099-01-01')");

      const result = await shiftDemoDates(conn);
      assert.equal(result.days, old);
      assert.deepEqual(await read(), fresh);
      const [kept] = await conn.query('SELECT DATE_FORMAT(deadline, "%Y-%m-%d") AS d FROM jobs WHERE id IN (?, ?) ORDER BY id', [imported.insertId, recent.insertId]);
      assert.deepEqual(kept.map((r) => r.d), ['2020-01-01', '2099-01-01']);
      assert.equal((await shiftDemoDates(conn)).days, 0, 'Chạy lần hai không dời thêm');
    } finally {
      await conn.rollback();
      conn.release();
    }
  });
});
