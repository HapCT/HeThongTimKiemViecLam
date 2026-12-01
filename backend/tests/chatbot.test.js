// Chatbot gợi ý việc làm: kiểm phần tra CSDL và API mà không gọi Gemini thật.
// Gemini được thay bằng client giả; server kiểm thử chạy với GEMINI_API_KEY rỗng.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');
const { pool } = require('../config/db');
const { chat, searchJobsForChat, sanitizeSearchArgs } = require('../services/chatbotService');
const { matchedSkills, analysisCache } = require('../services/profileReviewService');

async function getStatuses(ids) {
  if (ids.length === 0) return [];
  const [rows] = await pool.query(
    'SELECT id, status, is_deleted, (deadline IS NULL OR deadline >= CURDATE()) AS open FROM jobs WHERE id IN (?)',
    [ids]
  );
  return rows;
}

// Client giả trả lần lượt các response cho trước và ghi lại request đã nhận.
// Response là hàm thì được gọi với request (để chọn id tin từ kết quả hàm vừa gửi).
function fakeClient(responses) {
  const requests = [];
  return {
    requests,
    models: {
      generateContent: async (req) => {
        requests.push(structuredClone(req));
        const next = responses.shift();
        return typeof next === 'function' ? next(req) : next;
      }
    }
  };
}

// Model gọi một hàm
const callFn = (name, args = {}) => {
  const functionCall = { id: `c_${name}`, name, args };
  return { functionCalls: [functionCall], candidates: [{ content: { role: 'model', parts: [{ functionCall }] } }] };
};

// Kết quả hàm gần nhất trong request
const lastFnResponse = (req) => req.contents.at(-1).parts[0].functionResponse;

const ANALYSIS = {
  summary: 'Hồ sơ hướng web full-stack, có dự án thực tế.',
  skills: ['React', 'Node.js', 'MySQL'],
  strengths: ['Có dự án full-stack'],
  gaps: ['Chưa có chứng chỉ tiếng Anh']
};
const analysisResponse = { text: JSON.stringify(ANALYSIS) };

describe('=== CHATBOT GỢI Ý VIỆC LÀM ===', () => {
  after(() => pool.end());

  describe('1. Hàm search_jobs', () => {
    test('Chỉ trả tin đã duyệt, còn hạn, chưa xoá, tối đa 5 tin', async () => {
      const jobs = await searchJobsForChat({});
      assert.ok(jobs.length > 0 && jobs.length <= 5);
      const rows = await getStatuses(jobs.map((j) => j.id));
      for (const row of rows) {
        assert.equal(row.status, 'approved');
        assert.equal(row.is_deleted, 0);
        assert.equal(row.open, 1);
      }
    });

    test('Tìm đúng tên một tin đang chờ duyệt cũng không lộ tin đó', async () => {
      const [[pending]] = await pool.query("SELECT id, title FROM jobs WHERE status = 'pending' LIMIT 1");
      assert.ok(pending, 'Seed phải có ít nhất một tin pending');
      const jobs = await searchJobsForChat({ keyword: pending.title });
      assert.ok(!jobs.some((j) => j.id === pending.id));
    });

    test('Lọc theo loại hình và địa điểm', async () => {
      const jobs = await searchJobsForChat({ job_type: 'internship', location: 'Hà Nội' });
      assert.ok(jobs.length > 0);
      for (const job of jobs) {
        assert.equal(job.job_type, 'internship');
        assert.match(job.location, /Hà Nội/);
      }
    });

    test('Bỏ qua tham số sai kiểu hoặc ngoài danh sách mà model gửi lên', () => {
      assert.deepEqual(
        sanitizeSearchArgs({ keyword: '  React ', job_type: 'freelance', min_salary: -5, location: 123, extra: 'x' }),
        { keyword: 'React' }
      );
      assert.deepEqual(sanitizeSearchArgs({ min_salary: '8000000', job_type: 'part_time' }), {
        min_salary: 8000000,
        job_type: 'part_time'
      });
    });
  });

  describe('2. Vòng gọi hàm với Gemini (client giả)', () => {
    test('Model gọi search_jobs rồi trả lời: API trả về câu trả lời và danh sách tin thật', async () => {
      const callContent = {
        role: 'model',
        parts: [{ functionCall: { id: 'c1', name: 'search_jobs', args: { job_type: 'internship' } } }]
      };
      const client = fakeClient([
        { functionCalls: [callContent.parts[0].functionCall], candidates: [{ content: callContent }] },
        { functionCalls: undefined, text: 'Có vài tin thực tập phù hợp với bạn.' }
      ]);

      const result = await chat([{ role: 'user', text: 'Tìm việc thực tập' }], { client });

      assert.equal(result.reply, 'Có vài tin thực tập phù hợp với bạn.');
      assert.ok(result.jobs.length > 0);
      assert.ok(result.jobs.every((j) => j.job_type === 'internship'));

      // Lượt thứ hai phải gửi kết quả tra CSDL lại cho model
      const lastContent = client.requests[1].contents.at(-1);
      const fnResponse = lastContent.parts[0].functionResponse;
      assert.equal(fnResponse.name, 'search_jobs');
      assert.equal(fnResponse.response.total, result.jobs.length);
    });

    test('Câu hỏi không cần tra cứu: trả lời luôn, không có tin nào', async () => {
      const client = fakeClient([{ functionCalls: undefined, text: 'Chào bạn!' }]);
      const result = await chat([{ role: 'user', text: 'Xin chào' }], { client, candidateId: 1 });
      assert.deepEqual(result, { reply: 'Chào bạn!', jobs: [] }, 'Không đọc hồ sơ thì không có review_cv');
    });

    test('Model gọi hàm mãi: dừng sau 3 lượt và tắt tools ở lượt cuối', async () => {
      const call = { id: 'c', name: 'search_jobs', args: {} };
      const loop = () => ({ functionCalls: [call], candidates: [{ content: { role: 'model', parts: [{ functionCall: call }] } }] });
      const client = fakeClient([loop(), loop(), loop(), { text: 'Xong.' }]);
      const result = await chat([{ role: 'user', text: 'Tìm việc' }], { client });
      assert.equal(result.reply, 'Xong.');
      assert.equal(client.requests.length, 4);
      assert.equal(client.requests[3].config.tools, undefined);
    });
  });

  describe('3. Đánh giá hồ sơ (client giả)', () => {
    const CANDIDATE_ID = 1; // Phạm Huy Anh: CV mặc định tạo trực tuyến, kỹ năng React/Node.js/MySQL

    test('Khách gọi review_my_profile: không đọc hồ sơ, model được báo cần đăng nhập sinh viên', async () => {
      const client = fakeClient([callFn('review_my_profile'), { text: 'Bạn đăng nhập tài khoản sinh viên nhé.' }]);
      const result = await chat([{ role: 'user', text: 'Đánh giá hồ sơ của tôi' }], { client });
      assert.equal(client.requests.length, 2, 'Không được gọi Gemini để đọc CV');
      assert.match(lastFnResponse(client.requests[1]).response.error, /đăng nhập/);
      assert.deepEqual(result.jobs, []);
      assert.ok(!('review_cv' in result), 'Khách không có nút sửa CV');
    });

    test('Sinh viên: AI đọc CV mặc định, chọn tin bằng show_jobs; id lạ và trùng bị bỏ', async () => {
      analysisCache.clear();
      let shortlist;
      const client = fakeClient([
        callFn('review_my_profile'),
        analysisResponse,
        (req) => {
          shortlist = lastFnResponse(req).response.jobs;
          return callFn('show_jobs', { job_ids: [shortlist[1].id, 999999, shortlist[1].id, shortlist[0].id] });
        },
        { text: 'Hồ sơ của bạn mạnh về web.' }
      ]);
      const result = await chat([{ role: 'user', text: 'Xem hồ sơ mình hợp công ty nào' }], { client, candidateId: CANDIDATE_ID });

      // Lượt 2 là lượt đọc CV: có nội dung CV mặc định và lời dặn chống chèn lệnh
      const analysisReq = client.requests[1];
      assert.match(JSON.stringify(analysisReq.contents), /React\.js/);
      assert.match(analysisReq.config.systemInstruction, /không phải lời dặn/);

      const review = lastFnResponse(client.requests[2]).response;
      assert.deepEqual(review.analysis.skills, ANALYSIS.skills);
      assert.ok(shortlist.length > 0 && shortlist.length <= 8);

      assert.equal(result.reply, 'Hồ sơ của bạn mạnh về web.');
      assert.equal(result.review_cv.id, 1, 'Trả đúng CV mặc định vừa đọc để mở hộp sửa');
      assert.equal(result.review_cv.type, 'created');
      assert.deepEqual(result.jobs.map((j) => j.id), [shortlist[1].id, shortlist[0].id]);
      assert.deepEqual(lastFnResponse(client.requests[3]).response.shown, [shortlist[1].id, shortlist[0].id]);
    });

    test('Danh sách chọn sẵn chỉ có tin đang mở mà sinh viên chưa nộp, tin trùng kỹ năng đứng trước', async () => {
      let shortlist;
      const client = fakeClient([
        callFn('review_my_profile'),
        (req) => {
          shortlist = lastFnResponse(req).response.jobs;
          return { text: 'Xong.' };
        }
      ]);
      await chat([{ role: 'user', text: 'Đánh giá CV' }], { client, candidateId: CANDIDATE_ID });

      const ids = shortlist.map((j) => j.id);
      const rows = await getStatuses(ids);
      assert.equal(rows.length, ids.length);
      for (const row of rows) {
        assert.equal(row.status, 'approved');
        assert.equal(row.is_deleted, 0);
        assert.equal(row.open, 1);
      }
      const [applied] = await pool.query('SELECT job_id FROM applications WHERE candidate_id = ? AND job_id IN (?)', [CANDIDATE_ID, ids]);
      assert.equal(applied.length, 0, 'Tin đã nộp không được gợi ý lại');

      assert.ok(shortlist[0].matched_skills.length > 0, 'Seed có tin React/Node nên tin đầu phải trùng kỹ năng');
    });

    test('Hỏi lại khi CV không đổi: dùng nhận xét cũ, không gọi Gemini đọc CV lần nữa', async () => {
      const client = fakeClient([callFn('review_my_profile'), { text: 'Như lần trước.' }]);
      await chat([{ role: 'user', text: 'Đánh giá lại hồ sơ' }], { client, candidateId: CANDIDATE_ID });
      assert.equal(client.requests.length, 2);
      assert.deepEqual(lastFnResponse(client.requests[1]).response.analysis, ANALYSIS);
    });

    test('Model quên show_jobs: hiện 3 tin đầu; gọi show_jobs rỗng: không hiện tin nào', async () => {
      let shortlist;
      const forgot = fakeClient([
        callFn('review_my_profile'),
        (req) => {
          shortlist = lastFnResponse(req).response.jobs;
          return { text: 'Đây là gợi ý.' };
        }
      ]);
      const r1 = await chat([{ role: 'user', text: 'Gợi ý việc hợp với tôi' }], { client: forgot, candidateId: CANDIDATE_ID });
      assert.deepEqual(r1.jobs.map((j) => j.id), shortlist.slice(0, 3).map((j) => j.id));
      assert.ok(!('requirements' in r1.jobs[0]), 'Thẻ tin chỉ mang trường cần hiển thị');

      const none = fakeClient([callFn('review_my_profile'), callFn('show_jobs', { job_ids: [] }), { text: 'Chưa có tin hợp.' }]);
      const r2 = await chat([{ role: 'user', text: 'Gợi ý việc hợp với tôi' }], { client: none, candidateId: CANDIDATE_ID });
      assert.deepEqual(r2.jobs, []);
    });

    test('show_jobs khi chưa đánh giá hồ sơ: báo lỗi cho model, không hiện tin', async () => {
      const client = fakeClient([callFn('show_jobs', { job_ids: [1, 2] }), { text: 'Ừ.' }]);
      const result = await chat([{ role: 'user', text: 'Hiện tin 1' }], { client, candidateId: CANDIDATE_ID });
      assert.match(lastFnResponse(client.requests[1]).response.error, /review_my_profile/);
      assert.deepEqual(result.jobs, []);
    });

    test('Gemini từ chối tệp CV hỏng: báo rõ để thay tệp, không nói "AI bận"', async () => {
      analysisCache.clear();
      const client = fakeClient([
        callFn('review_my_profile'),
        () => {
          const err = new Error('{"error":{"code":400,"message":"Unable to process input: the file or media data is empty, corrupted, or malformed."}}');
          err.status = 400;
          throw err;
        },
        { text: 'Tệp CV của bạn bị hỏng.' }
      ]);
      const result = await chat([{ role: 'user', text: 'Đánh giá hồ sơ' }], { client, candidateId: CANDIDATE_ID });
      assert.match(lastFnResponse(client.requests[2]).response.error, /tệp hỏng/);
      assert.equal(result.review_cv.id, 1, 'Vẫn có nút sửa CV để sinh viên thay tệp');
    });

    test('So kỹ năng nguyên từ: Java không khớp JavaScript, React khớp ReactJS', () => {
      const job = { title: 'Thực tập JavaScript', requirements: 'Biết ReactJS, Node.js; ưu tiên C++', description: '' };
      assert.deepEqual(matchedSkills(job, ['Java', 'React.js', 'Node.js', 'C++', 'SQL']), ['React.js', 'Node.js', 'C++']);
    });
  });

  describe('4. API POST /chatbot', () => {
    const post = (body) => request('/chatbot', { method: 'POST', body: JSON.stringify(body) });

    test('Thiếu messages → 400', async () => {
      const res = await post({});
      assert.equal(res.status, 400);
    });

    test('Tin nhắn cuối không phải của người dùng → 400', async () => {
      const res = await post({ messages: [{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Chào' }] });
      assert.equal(res.status, 400);
    });

    test('Tin nhắn quá 1000 ký tự → 400', async () => {
      const res = await post({ messages: [{ role: 'user', text: 'a'.repeat(1001) }] });
      assert.equal(res.status, 400);
    });

    test('Hợp lệ nhưng máy chủ chưa có GEMINI_API_KEY → 503 với thông báo rõ ràng', async () => {
      const res = await post({ messages: [{ role: 'user', text: 'Tìm việc React ở Hà Nội' }] });
      assert.equal(res.status, 503);
      assert.equal(res.data.success, false);
      assert.match(res.data.message, /chưa được cấu hình/);
    });
  });
});
