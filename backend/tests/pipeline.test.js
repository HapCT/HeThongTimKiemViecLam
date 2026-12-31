// Luồng trạng thái hồ sơ ứng tuyển và tìm kiếm ứng viên của doanh nghiệp.
// Tự tạo tin, ứng viên, CV và đơn riêng để không phụ thuộc dữ liệu seed (node --test chạy các file song song).
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, login } = require('./helpers');
const { pool } = require('../config/db');

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });
const stamp = Date.now();

after(() => pool.end());

async function registerCandidate(suffix, extra = {}) {
  const res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: `pipeline.${suffix}.${stamp}@example.test`,
      password: 'Pass1234',
      role: 'candidate',
      phone: '0909999999',
      fullName: `Ứng Viên Luồng ${suffix}`,
      university: 'ĐH Sư phạm Kỹ thuật Hưng Yên',
      major: 'Công nghệ thông tin',
      ...extra
    })
  });
  assert.strictEqual(res.status, 201, JSON.stringify(res.data));
  return res.data.data.token;
}

async function createOpenFptJob(fptToken, adminToken) {
  const res = await request('/jobs', {
    method: 'POST',
    headers: authHeader(fptToken),
    body: JSON.stringify({
      title: `Thực tập sinh Kotlin luồng trạng thái ${stamp}`,
      category_id: 1,
      job_type: 'full_time',
      location: 'Hà Nội',
      salary_negotiable: true,
      quantity: 5,
      deadline: '2099-12-31',
      description: 'Phát triển ứng dụng Android bằng Kotlin.',
      requirements: 'Biết Kotlin và Android'
    })
  });
  assert.strictEqual(res.status, 201, JSON.stringify(res.data));
  const jobId = res.data.data.id;
  const review = await request(`/admin/jobs/${jobId}/review`, {
    method: 'PATCH',
    headers: authHeader(adminToken),
    body: JSON.stringify({ status: 'approved' })
  });
  assert.strictEqual(review.status, 200, JSON.stringify(review.data));
  return jobId;
}

async function applyWithNewCandidate(suffix, jobId, existingToken) {
  const token = existingToken || await registerCandidate(suffix);
  const cv = await request('/candidates/cvs', {
    method: 'POST',
    headers: authHeader(token),
    body: JSON.stringify({ title: `CV ${suffix}`, content: { summary: 'CV kiểm thử' } })
  });
  assert.strictEqual(cv.status, 201, JSON.stringify(cv.data));
  const apply = await request('/applications', {
    method: 'POST',
    headers: authHeader(token),
    body: JSON.stringify({ job_id: jobId, cv_id: cv.data.data.id })
  });
  assert.strictEqual(apply.status, 201, JSON.stringify(apply.data));
  return apply.data.data.id;
}

describe('=== LUỒNG TRẠNG THÁI HỒ SƠ VÀ TÌM ỨNG VIÊN ===', () => {
  let adminToken, fptToken, viettelToken, candToken, jobId;

  before(async () => {
    adminToken = await login('admin@utehy.edu.vn');
    fptToken = await login('hr@fpt.com');
    viettelToken = await login('hr@viettel.com.vn');
    candToken = await login('phamhuyanh44@gmail.com');
    jobId = await createOpenFptJob(fptToken, adminToken);
  });

  describe('1. Chuyển trạng thái hồ sơ', () => {
    const patchStatus = (token, appId, status) => request(`/applications/${appId}/status`, {
      method: 'PATCH',
      headers: authHeader(token),
      body: JSON.stringify({ status })
    });

    test('Đi đúng thứ tự submitted -> viewed -> interview -> accepted', async () => {
      const appId = await applyWithNewCandidate('dung', jobId);
      for (const status of ['viewed', 'interview', 'accepted']) {
        const res = await patchStatus(fptToken, appId, status);
        assert.strictEqual(res.status, 200, `${status}: ${JSON.stringify(res.data)}`);
      }
    });

    test('Nhảy thẳng submitted -> accepted bị từ chối 409, kèm danh sách bước hợp lệ', async () => {
      const appId = await applyWithNewCandidate('nhay', jobId);
      const res = await patchStatus(fptToken, appId, 'accepted');
      assert.strictEqual(res.status, 409);
      assert.strictEqual(res.data.code, 'INVALID_STATUS_TRANSITION');
      assert.strictEqual(res.data.data.current_status, 'submitted');
      assert.deepStrictEqual(res.data.data.allowed_statuses.sort(), ['interview', 'rejected', 'viewed']);
    });

    test('Giữ nguyên trạng thái hoặc quay ngược đều bị 409', async () => {
      const appId = await applyWithNewCandidate('nguoc', jobId);
      assert.strictEqual((await patchStatus(fptToken, appId, 'submitted')).status, 409);
      assert.strictEqual((await patchStatus(fptToken, appId, 'viewed')).status, 200);
      assert.strictEqual((await patchStatus(fptToken, appId, 'submitted')).status, 409);
    });

    test('Hồ sơ đã từ chối không đổi được nữa và không hẹn phỏng vấn được', async () => {
      const appId = await applyWithNewCandidate('tuchoi', jobId);
      assert.strictEqual((await patchStatus(fptToken, appId, 'rejected')).status, 200);
      assert.strictEqual((await patchStatus(fptToken, appId, 'interview')).status, 409);

      const interview = await request('/interviews', {
        method: 'POST',
        headers: authHeader(fptToken),
        body: JSON.stringify({
          application_id: appId,
          scheduled_at: '2099-01-15 09:00:00',
          format: 'offline',
          location: 'Hà Nội'
        })
      });
      assert.strictEqual(interview.status, 409, JSON.stringify(interview.data));
    });

    test('Hẹn phỏng vấn hồ sơ mới nộp vẫn được và chuyển sang interview', async () => {
      const appId = await applyWithNewCandidate('henpv', jobId);
      const interview = await request('/interviews', {
        method: 'POST',
        headers: authHeader(fptToken),
        body: JSON.stringify({
          application_id: appId,
          scheduled_at: '2099-01-15 09:00:00',
          format: 'offline',
          location: 'Hà Nội'
        })
      });
      assert.strictEqual(interview.status, 201, JSON.stringify(interview.data));
      // Từ interview chỉ còn accepted/rejected
      assert.strictEqual((await patchStatus(fptToken, appId, 'viewed')).status, 409);
      assert.strictEqual((await patchStatus(fptToken, appId, 'accepted')).status, 200);
    });

    test('Đổi trạng thái lịch phỏng vấn thì bên kia nhận thông báo, lịch đã huỷ thì không trả lời được', async () => {
      const token = await registerCandidate('baolich');
      const appId = await applyWithNewCandidate('baolich', jobId, token);
      const created = await request('/interviews', {
        method: 'POST',
        headers: authHeader(fptToken),
        body: JSON.stringify({ application_id: appId, scheduled_at: '2099-01-15 09:00:00', format: 'offline', location: 'Hà Nội' })
      });
      assert.strictEqual(created.status, 201, JSON.stringify(created.data));
      const interviewId = created.data.data.id;
      const setStatus = (who, status) => request(`/interviews/${interviewId}/status`, {
        method: 'PATCH', headers: authHeader(who), body: JSON.stringify({ status })
      });
      const titles = async (who) => (await request('/notifications', { headers: authHeader(who) })).data.data
        .filter((n) => n.type === 'interview' && n.ref_id === interviewId).map((n) => n.title);

      assert.strictEqual((await setStatus(token, 'confirmed')).status, 200);
      assert.deepStrictEqual(await titles(fptToken), ['Ứng Viên Luồng baolich đã xác nhận lịch phỏng vấn']);
      // Bấm lại cùng trạng thái không báo thêm
      assert.strictEqual((await setStatus(token, 'confirmed')).status, 200);
      assert.strictEqual((await titles(fptToken)).length, 1);

      assert.strictEqual((await setStatus(fptToken, 'cancelled')).status, 200);
      assert.ok((await titles(token)).some((t) => t.endsWith('đã huỷ lịch phỏng vấn')));
      assert.strictEqual((await setStatus(token, 'confirmed')).status, 409);
    });

    test('Lịch phỏng vấn đã qua giờ hẹn: không đặt được, ứng viên không trả lời được, công ty vẫn đánh dấu xong được', async () => {
      const token = await registerCandidate('lichqua');
      const appId = await applyWithNewCandidate('lichqua', jobId, token);
      const schedule = (when) => request('/interviews', {
        method: 'POST', headers: authHeader(fptToken),
        body: JSON.stringify({ application_id: appId, scheduled_at: when, format: 'offline', location: 'Hà Nội' })
      });
      assert.strictEqual((await schedule('2020-01-15 09:00:00')).status, 400);
      const created = await schedule('2099-01-15 09:00:00');
      assert.strictEqual(created.status, 201, JSON.stringify(created.data));
      const id = created.data.data.id;
      await pool.query("UPDATE interviews SET scheduled_at = NOW() - INTERVAL 1 HOUR WHERE id = ?", [id]);
      const setStatus = (who, status) => request(`/interviews/${id}/status`, {
        method: 'PATCH', headers: authHeader(who), body: JSON.stringify({ status })
      });
      for (const status of ['confirmed', 'declined']) {
        const res = await setStatus(token, status);
        assert.strictEqual(res.status, 409);
        assert.match(res.data.message, /đã qua giờ hẹn/);
      }
      assert.strictEqual((await setStatus(fptToken, 'done')).status, 200);
    });

    test('Mở lại tin đã đóng: về chờ duyệt, không tự duyệt được', async () => {
      const id = await createOpenFptJob(fptToken, adminToken);
      const setJob = (status) => request(`/jobs/${id}/status`, {
        method: 'PATCH', headers: authHeader(fptToken), body: JSON.stringify({ status })
      });
      assert.strictEqual((await setJob('closed')).status, 200);
      assert.strictEqual((await setJob('approved')).status, 403);
      assert.strictEqual((await setJob('pending')).status, 200);
      const mine = (await request('/jobs/company/my-jobs', { headers: authHeader(fptToken) })).data.data;
      assert.strictEqual(mine.find((j) => j.id === id).status, 'pending');
    });

    test('Doanh nghiệp khác vẫn bị chặn 403 trước khi xét trạng thái', async () => {
      const appId = await applyWithNewCandidate('khac', jobId);
      assert.strictEqual((await patchStatus(viettelToken, appId, 'viewed')).status, 403);
    });
  });

  describe('2. Tìm kiếm ứng viên', () => {
    const uniqueMajor = `Khoa học dữ liệu ${stamp}`;

    before(async () => {
      await registerCandidate('timkiem', { major: uniqueMajor });
    });

    test('Khách 401, ứng viên 403', async () => {
      assert.strictEqual((await request('/candidates/search')).status, 401);
      assert.strictEqual((await request('/candidates/search', { headers: authHeader(candToken) })).status, 403);
    });

    test('Doanh nghiệp tìm theo ngành ra đúng ứng viên, không lộ email/số điện thoại', async () => {
      const res = await request(`/candidates/search?major=${encodeURIComponent(uniqueMajor)}`, {
        headers: authHeader(fptToken)
      });
      assert.strictEqual(res.status, 200, JSON.stringify(res.data));
      assert.strictEqual(res.data.meta.total, 1);
      const found = res.data.data[0];
      assert.strictEqual(found.major, uniqueMajor);
      for (const field of ['email', 'phone', 'address', 'birth_date', 'user_id', 'file_url']) {
        assert.ok(!(field in found), `không được trả về ${field}`);
      }
    });

    test('Tham số sai bị 400', async () => {
      const gpa = await request('/candidates/search?min_gpa=5', { headers: authHeader(fptToken) });
      assert.strictEqual(gpa.status, 400);
      const job = await request('/candidates/search?job_id=abc', { headers: authHeader(fptToken) });
      assert.strictEqual(job.status, 400);
    });

    test('Gợi ý theo tin: tin của mình 200, tin của công ty khác 404', async () => {
      const own = await request(`/candidates/search?job_id=${jobId}`, { headers: authHeader(fptToken) });
      assert.strictEqual(own.status, 200, JSON.stringify(own.data));
      assert.ok(Array.isArray(own.data.data));
      const other = await request(`/candidates/search?job_id=${jobId}`, { headers: authHeader(viettelToken) });
      assert.strictEqual(other.status, 404);
    });

    test('limit bị giới hạn tối đa 50', async () => {
      const res = await request('/candidates/search?limit=999', { headers: authHeader(fptToken) });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.meta.limit, 50);
    });
  });
});
