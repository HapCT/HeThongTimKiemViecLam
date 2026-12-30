// Nhập tin tuyển dụng thật ở Việt Nam từ API công khai của các công ty.
//   npm run import-jobs                      chỉ xem trước, không ghi
//   npm run import-jobs -- --yes             ghi vào CSDL trong .env
//   npm run import-jobs -- --yes --limit=20 --company=bosch
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { SOURCES, accountEmail, pick, fromSmartRecruiters, fromGreenhouse, saveCompany } = require('../services/jobImport');

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const WRITE = process.argv.includes('--yes');
const LIMIT = Math.min(Math.max(parseInt(arg('limit'), 10) || 50, 1), 200);
const LOGO_DIR = path.join(__dirname, '..', 'uploads', 'images');

async function fetchOk(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'student-project-job-import/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res;
}
const getJson = async (url) => (await fetchOk(url)).json();

// Tải lần lượt theo nhóm 4 để không dồn vào máy chủ của họ
async function mapSlowly(items, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += 4) out.push(...await Promise.all(items.slice(i, i + 4).map(fn)));
  return out;
}

async function loadSmartRecruiters(source) {
  const base = `https://api.smartrecruiters.com/v1/companies/${source.id}/postings`;
  const all = [];
  for (let total = 1; all.length < total;) {
    const page = await getJson(`${base}?country=vn&limit=100&offset=${all.length}`);
    if (page.content.length === 0) break;
    all.push(...page.content);
    total = page.totalFound;
  }
  const chosen = pick(all.map((p) => ({ ref: p.id, title: p.name, level: p.experienceLevel?.label, posted: p.releasedDate })), LIMIT);
  const details = await mapSlowly(chosen, (p) => getJson(`${base}/${p.ref}`).catch((e) => { console.warn(`  bỏ qua một tin: ${e.message}`); return null; }));
  // Địa chỉ tin là .../<công ty>/<mã>-<tên>: tên đổi được nên lưu theo mã
  const url = (id) => `https://jobs.smartrecruiters.com/${source.id}/${id}`;
  const jobs = details.filter((p) => p && p.active !== false).map((p) => ({ ...fromSmartRecruiters(source, p), source_url: url(p.id) }));
  let logo = null;
  if (WRITE && jobs[0]) {
    const html = await (await fetchOk(details.find(Boolean).postingUrl)).text().catch(() => '');
    logo = html.match(/https:\/\/c\.smartrecruiters\.com\/sr-company-(?:images|logo)[^"' ]+/)?.[0].replace(/&amp;/g, '&') || null;
  }
  return { total: all.length, jobs, openUrls: all.map((p) => url(p.id)), logo };
}

async function loadGreenhouse(source) {
  const { jobs: all } = await getJson(`https://boards-api.greenhouse.io/v1/boards/${source.id}/jobs?content=true`);
  const local = all.filter((j) => /viet ?nam|ha ?noi|ho chi minh/i.test(j.location?.name || ''));
  const byId = new Map(local.map((j) => [j.id, j]));
  const chosen = pick(local.map((j) => ({ ref: j.id, title: j.title, posted: j.first_published || j.updated_at })), LIMIT);
  return { total: local.length, jobs: chosen.map((c) => fromGreenhouse(source, byId.get(c.ref))), openUrls: local.map((j) => j.absolute_url), logo: null };
}

async function saveLogo(source, url) {
  if (!url) return null;
  try {
    const res = await fetchOk(url);
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[res.headers.get('content-type')?.split(';')[0]];
    if (!ext) return null;
    fs.mkdirSync(LOGO_DIR, { recursive: true });
    const name = `import_logo_${source.key}.${ext}`;
    fs.writeFileSync(path.join(LOGO_DIR, name), Buffer.from(await res.arrayBuffer()));
    return `/uploads/images/${name}`;
  } catch (e) {
    console.warn(`  không tải được logo: ${e.message}`);
    return null;
  }
}

(async () => {
  const sources = arg('company') ? SOURCES.filter((s) => s.key === arg('company')) : SOURCES;
  if (sources.length === 0) throw new Error(`Không có công ty này. Chọn một trong: ${SOURCES.map((s) => s.key).join(', ')}`);
  if (WRITE && !process.env.SEED_PASSWORD) throw new Error('Đặt SEED_PASSWORD trong .env trước: đây là mật khẩu của các tài khoản công ty mô phỏng');
  console.log(WRITE ? `Ghi vào CSDL ${process.env.DB_NAME || 'job_system'}` : 'Xem trước, chưa ghi gì (thêm --yes để ghi)');

  const { pool } = require('../config/db');
  const passwordHash = WRITE ? await bcrypt.hash(process.env.SEED_PASSWORD, 10) : null;
  let failed = 0;
  for (const source of sources) {
    try {
      const { total, jobs, openUrls, logo } = await (source.api === 'smartrecruiters' ? loadSmartRecruiters(source) : loadGreenhouse(source));
      const interns = jobs.filter((j) => j.job_type === 'internship').length;
      let line = `${source.name}: ${total} tin ở nguồn, chọn ${jobs.length} (${interns} thực tập)`;
      if (WRITE && jobs.length > 0) {
        const r = await saveCompany(pool, source, { jobs, openUrls, logoUrl: await saveLogo(source, logo), passwordHash });
        line += `, thêm ${r.created}, cập nhật ${r.updated}, đóng ${r.closed} | ${accountEmail(source)}`;
      }
      console.log(line);
      if (!WRITE) jobs.slice(0, 3).forEach((j) => console.log(`   - ${j.title} | ${j.location} | ${j.category} | ${j.skills.join(', ')}`));
    } catch (error) {
      failed += 1; // một công ty lỗi thì các công ty khác vẫn nhập được
      console.error(`${source.name}: lỗi, bỏ qua. ${error.message}`);
    }
  }
  await pool.end();
  if (failed) process.exitCode = 1;
})().catch((error) => { console.error(`Lỗi: ${error.message}`); process.exit(1); });
