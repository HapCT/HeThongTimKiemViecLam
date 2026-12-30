const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const { request, login } = require('./helpers');

// Dữ liệu sai từ người gọi phải trả 4xx (hoặc bỏ qua bộ lọc), không được làm API lỗi 500
describe('Dữ liệu sai không làm API lỗi 500', () => {
  let candidate, company, admin;
  const call = (method, url, token, body) => request(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body !== undefined && { body: JSON.stringify(body) })
  });

  before(async () => {
    [candidate, company, admin] = await Promise.all(['nguyenvanan@utehy.edu.vn', 'hr@fpt.com', 'admin@utehy.edu.vn'].map((e) => login(e)));
  });

  test('Mã trên đường dẫn không phải số nguyên dương trả 400', async () => {
    const cases = [
      ['GET', '/jobs/abc', candidate], ['POST', '/companies/abc/follow', candidate], ['DELETE', '/companies/abc/follow', candidate],
      ['PATCH', '/candidates/cvs/abc/default', candidate], ['PATCH', '/notifications/abc/read', candidate], ['DELETE', '/job-alerts/abc', candidate],
      ['POST', '/saved-jobs/-1', candidate], ['DELETE', '/companies/photos/abc', company], ['DELETE', '/categories/abc', admin],
      ['GET', '/internships/1e5', admin], ['PATCH', '/admin/users/99999999999999/status', admin]
    ];
    for (const [method, url, token] of cases) {
      const res = await call(method, url, token, method === 'GET' ? undefined : {});
      assert.strictEqual(res.status, 400, `${method} ${url}`);
    }
    assert.strictEqual((await call('GET', '/jobs/999999', candidate)).status, 404);
  });

  test('Bộ lọc lương và số trang sai bị bỏ qua, không lỗi', async () => {
    const res = await request('/jobs?min_salary=abc&max_salary=xyz');
    assert.strictEqual(res.status, 200);
    assert.ok(res.data.data.jobs.length > 0, 'lương sai không được lọc mất hết tin');
    const huge = '9'.repeat(30);
    for (const [url, token] of [['/jobs', candidate], ['/internships', admin], ['/candidates/search', company]]) {
      assert.strictEqual((await call('GET', `${url}?page=${huge}`, token)).status, 200, url);
    }
  });

  test('Ngành nghề: tên sai kiểu, trống, quá dài bị chặn; đổi trùng tên trả 409', async () => {
    for (const name of [{ a: 1 }, 5, '   ', 'x'.repeat(151), undefined]) {
      assert.strictEqual((await call('POST', '/categories', admin, { name })).status, 400);
      assert.strictEqual((await call('PUT', '/categories/1', admin, { name })).status, 400);
    }
    const [first, second] = (await request('/categories')).data.data;
    assert.strictEqual((await call('PUT', `/categories/${first.id}`, admin, { name: second.name })).status, 409);
    assert.strictEqual((await call('PUT', `/categories/${first.id}`, admin, { name: ` ${first.name} ` })).status, 200);
    assert.strictEqual((await request('/categories')).data.data[0].name, first.name);
  });

  test('Lưu tin: mã sai kiểu trả 400; hai lượt cùng lúc không lỗi 500', async () => {
    for (const job_id of [{ job_id: 1 }, 'abc', -1]) {
      assert.strictEqual((await call('POST', '/saved-jobs/toggle', candidate, { job_id })).status, 400);
    }
    // Tài khoản riêng, vì các file test chạy song song
    const email = `luutin.${Date.now()}@utehy.edu.vn`;
    await request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password: 'Password123!', role: 'candidate', fullName: 'Lưu Tin' }) });
    const fresh = await login(email, 'Password123!');
    const res = await Promise.all([...Array(40)].map(() => call('POST', '/saved-jobs/toggle', fresh, { job_id: 1 })));
    assert.deepStrictEqual([...new Set(res.map((r) => r.status))], [200]);
    // 40 lượt bật/tắt lần lượt thì cuối cùng về trạng thái chưa lưu
    assert.strictEqual((await call('GET', '/saved-jobs', fresh)).data.data.length, 0);
  });
});
