// Chuyển tin từ API tuyển dụng công khai (SmartRecruiters, Greenhouse) sang bảng jobs của hệ thống.
// Phần đổi dữ liệu là hàm thuần để test được mà không cần mạng.
const crypto = require('crypto');

// Tài khoản mô phỏng dùng đuôi .example (dành riêng cho ví dụ, không có hộp thư thật)
const SOURCES = [
  { key: 'bosch', api: 'smartrecruiters', id: 'BoschGroup', name: 'Bosch Việt Nam', industry: 'Kỹ thuật, công nghệ và sản xuất', website: 'https://www.bosch.com.vn' },
  { key: 'eurofins', api: 'smartrecruiters', id: 'Eurofins', name: 'Eurofins Việt Nam', industry: 'Kiểm nghiệm và phân tích', website: 'https://www.eurofins.vn' },
  { key: 'sgs', api: 'smartrecruiters', id: 'SGS', name: 'SGS Việt Nam', industry: 'Giám định và chứng nhận', website: 'https://www.sgs.com' },
  { key: 'accor', api: 'smartrecruiters', id: 'AccorHotel', name: 'Accor', industry: 'Khách sạn và du lịch', website: 'https://group.accor.com' },
  { key: 'grab', api: 'smartrecruiters', id: 'Grab', name: 'Grab Việt Nam', industry: 'Công nghệ và dịch vụ số', website: 'https://www.grab.com/vn' },
  { key: 'endava', api: 'smartrecruiters', id: 'Endava', name: 'Endava Việt Nam', industry: 'Phần mềm và dịch vụ CNTT', website: 'https://www.endava.com' },
  { key: 'nielseniq', api: 'smartrecruiters', id: 'NielsenIQ', name: 'NielsenIQ Việt Nam', industry: 'Nghiên cứu thị trường và dữ liệu', website: 'https://nielseniq.com' },
  { key: 'ubisoft', api: 'smartrecruiters', id: 'Ubisoft2', name: 'Ubisoft Đà Nẵng', industry: 'Phát triển game', website: 'https://www.ubisoft.com' },
  { key: 'axon', api: 'greenhouse', id: 'axon', name: 'Axon Việt Nam', industry: 'Công nghệ và thiết bị an toàn', website: 'https://www.axon.com' },
  { key: 'binance', api: 'greenhouse', id: 'binance', name: 'Binance', industry: 'Công nghệ tài chính', website: 'https://www.binance.com' }
];
const accountEmail = (source) => `tuyendung@${source.key}.example`;
const careersUrl = (source) => (source.api === 'smartrecruiters'
  ? `https://careers.smartrecruiters.com/${source.id}` : `https://job-boards.greenhouse.io/${source.id}`);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…' };
const decodeEntities = (text) => String(text || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
});

// HTML của nguồn thành chữ thuần: web hiện mô tả dạng chữ, và không để lọt mã lạ vào CSDL.
// Email, số điện thoại trong tin thường là của người tuyển dụng nên bị ẩn.
function htmlToText(html) {
  return decodeEntities(String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|ul|ol|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email đã ẩn]')
    .replace(/(?:\+84|\b0)(?:[ .-]?\d){9}\b/g, '[số điện thoại đã ẩn]')
    .replace(/[ \u00a0\t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n- *(?=\n|$)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const plain = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

const PROVINCES = [
  [/ho ?chi ?minh|hcmc?\b|sai ?gon|thu duc|quan \d|tan binh|tan phu\b/, 'TP. Hồ Chí Minh'],
  [/ha ?noi|hoan kiem|ba dinh|cau giay/, 'Hà Nội'], [/da ?nang/, 'Đà Nẵng'], [/hung yen/, 'Hưng Yên'], [/hai ?phong|hai thanh|duong kinh/, 'Hải Phòng'],
  [/bac ninh|tu son/, 'Bắc Ninh'], [/dong nai|long thanh|an phuoc/, 'Đồng Nai'], [/phu quoc|an giang|kien giang/, 'An Giang'],
  [/khanh hoa|cam lam|nha trang/, 'Khánh Hoà'], [/binh duong/, 'Bình Dương'], [/vung tau/, 'Vũng Tàu'], [/can tho/, 'Cần Thơ'],
  [/quy nhon|gia lai/, 'Gia Lai'], [/quang ninh/, 'Quảng Ninh'], [/thai nguyen/, 'Thái Nguyên']
];
const province = (text) => PROVINCES.find(([pattern]) => pattern.test(plain(text)))?.[1] || 'Việt Nam';

// Xếp ngành theo tên tin trước, rồi mới tới nhóm việc của nguồn (nhóm của nguồn hay để chung chung)
const CATEGORY_RULES = [
  [/software|developer|devops|\bit\b|\bai\b|data|cloud|\bqa\b|test automation|android|ios|frontend|backend|full.?stack|cyber|lap trinh|information technology|infrastructure engineer|firmware|\bsap\b/, 'Công nghệ thông tin'],
  // Không bắt chữ "design" trần: "Mechanical Design" là kỹ thuật
  [/graphic|designer|\bui\b|\bux\b|\b[23]d\b|artist|art\/creative|thiet ke do hoa/, 'Thiết kế đồ họa & UI/UX'],
  [/marketing|communication|content|public relations|social media|truyen thong|brand/, 'Marketing & Truyền thông'],
  [/account(ant|ing)|financ|audit|\btax\b|ke toan|tai chinh|treasury|controlling/, 'Kinh tế - Tài chính'],
  [/\bhr(bp)?\b|human resources|recruit|talent acquisition|admin|nhan su|hanh chinh|payroll|legal|secretary/, 'Hành chính - Nhân sự'],
  [/hotel|chef|cook|restaurant|bartender|waiter|waitress|housekeep|front office|guest|culinary|\bspa\b|\bf&b\b|food & beverage|kitchen|pastry|concierge|commis|butler|le tan|bep/, 'Du lịch - Nhà hàng - Khách sạn'],
  [/\blab\b|laboratory|chemi|microbio|analyst.*(food|water)|kiem nghiem|hoa hoc|inspector|inspection|quality|auditor|giam dinh|testing/, 'Kiểm nghiệm - Chất lượng'],
  [/sales|customer|business development|account manage|kinh doanh|khach hang|merchant|partner/, 'Kinh doanh - Chăm sóc khách hàng'],
  [/logistic|supply chain|purchas|warehouse|procurement|kho van/, 'Logistics - Chuỗi cung ứng'],
  [/engineer|mechan|electr|manufactur|production|maintenance|technician|ky thuat|ky su|co khi|dien/, 'Kỹ thuật - Cơ điện tử'],
  [/training|teacher|education|dao tao/, 'Giáo dục & Đào tạo']
];
function categoryOf(title, group, source) {
  // Nhóm việc của Accor ghi chung là Customer Service nên chỉ xét tên tin
  for (const text of source.key === 'accor' ? [title] : [title, group]) {
    const hit = CATEGORY_RULES.find(([pattern]) => pattern.test(plain(text)));
    if (hit) return hit[1];
  }
  return { accor: 'Du lịch - Nhà hàng - Khách sạn', eurofins: 'Kiểm nghiệm - Chất lượng', sgs: 'Kiểm nghiệm - Chất lượng', bosch: 'Kỹ thuật - Cơ điện tử' }[source.key] || 'Kinh tế - Tài chính';
}

const SKILLS = ['Python', 'Java', 'JavaScript', 'TypeScript', 'C#', 'C++', 'Golang', 'Kotlin', 'Swift', 'PHP', 'SQL', 'React', 'Angular', 'Vue', 'Node.js', '.NET', 'Spring', 'AWS', 'Azure', 'Docker', 'Kubernetes', 'Linux', 'Git', 'CI/CD', 'Jenkins',
  'Machine Learning', 'Generative AI', 'Power BI', 'Tableau', 'Excel', 'PowerPoint', 'SAP', 'AutoCAD', 'SolidWorks', 'MATLAB', 'PLC', 'AUTOSAR', 'Agile', 'Scrum', 'Jira', 'Figma', 'Photoshop', 'Illustrator', 'SEO', 'HACCP', 'HPLC', 'ISO 17025', 'ISO 9001'];
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const skillsOf = (text) => SKILLS.filter((s) => new RegExp(`(?<![\\w.])${escapeRegExp(s)}(?![\\w+#])`, s === 'Excel' ? '' : 'i').test(text)).slice(0, 8);

const isInternship = (title, level = '') => /\bintern(ship)?\b|thực tập|\btrainee\b/i.test(title) || /^intern/i.test(level);
// Trang dành cho sinh viên: bỏ tin quản lý và tin đòi nhiều năm kinh nghiệm ngay từ tên
const isSeniorTitle = (title) => /\b(senior|sr|manager|head|director|lead|leader|principal|staff (software )?engineer|expert|chief|supervisor|vp|president)\b|trưởng|giám đốc|quản lý/i.test(title);

function internshipInfo(text) {
  const months = text.match(/(?:intern|duration|period|commit|available|full.?time|thời gian|thời hạn|thực tập)[^.\n]{0,60}?\b(\d{1,2})(?:\s*(?:-|–|to|đến)\s*\d{1,2})?\s*(?:months?|tháng)/i);
  const days = text.match(/\b([1-6])(?:\s*(?:-|–|to)\s*[1-6])?\s*(?:full\s*)?(?:days?|ngày|buổi)\s*(?:\/|per|a|mỗi|một)\s*(?:week|tuần)/i);
  const duration = months ? Number(months[1]) : null;
  return { duration_months: duration >= 1 && duration <= 12 ? duration : null, sessions_per_week: days ? Number(days[1]) : null };
}

function buildJob(source, raw) {
  const title = decodeEntities(raw.title).replace(/\s+/g, ' ').trim().slice(0, 255);
  const internship = isInternship(title, raw.level);
  const text = [raw.description, raw.requirements, raw.benefits].join('\n');
  return {
    source_url: raw.url,
    title,
    description: raw.description || title,
    requirements: raw.requirements || null,
    benefits: raw.benefits || null,
    category: categoryOf(title, raw.group, source),
    location: province(raw.location),
    job_type: internship ? 'internship' : /part.?time/i.test(raw.employment || '') ? 'part_time' : 'full_time',
    skills: skillsOf(`${title}\n${text}`),
    posted_at: new Date(raw.posted),
    ...(internship ? internshipInfo(text) : { duration_months: null, sessions_per_week: null })
  };
}

function fromSmartRecruiters(source, posting) {
  const part = (name) => htmlToText(posting.jobAd?.sections?.[name]?.text);
  const l = posting.location || {};
  return {
    company_description: part('companyDescription'),
    address: [l.address, l.city, l.region].filter(Boolean).join(', '),
    ...buildJob(source, {
      url: posting.postingUrl, title: posting.name, level: posting.experienceLevel?.label, employment: posting.typeOfEmployment?.label,
      group: [posting.function?.label, posting.department?.label].filter(Boolean).join(' '), location: [l.region, l.city].filter(Boolean).join(' '), posted: posting.releasedDate,
      description: part('jobDescription'), requirements: part('qualifications'), benefits: part('additionalInformation')
    })
  };
}

function fromGreenhouse(source, job) {
  const html = decodeEntities(job.content);
  const intro = html.match(/<div class="content-intro">([\s\S]*?)<\/div>/i);
  return {
    company_description: htmlToText(intro?.[1]),
    address: job.location?.name || '',
    ...buildJob(source, {
      url: job.absolute_url, title: job.title, group: (job.departments || []).map((d) => d.name).join(' '), location: job.location?.name, posted: job.first_published || job.updated_at,
      description: htmlToText(intro ? html.replace(intro[0], '') : html)
    })
  };
}

// Tin thực tập và fresher lên trước, rồi tới tin mới đăng
function pick(items, limit) {
  const rank = (i) => (isInternship(i.title, i.level) ? 0 : /fresher|junior|graduate/i.test(i.title) ? 1 : 2);
  return items.filter((i) => rank(i) < 2 || !isSeniorTitle(i.title))
    .sort((a, b) => rank(a) - rank(b) || new Date(b.posted) - new Date(a.posted)).slice(0, limit);
}

// Ghi một công ty và các tin của nó trong một giao dịch. Chạy lại thì cập nhật theo source_url.
// jobs: tin đã chọn; openUrls: mọi tin còn mở ở nguồn, tin nhập trước đây không còn trong đó thì đóng.
async function saveCompany(pool, source, { jobs, openUrls, logoUrl, passwordHash }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const email = accountEmail(source);
    let [[user]] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
    if (!user) {
      const [created] = await conn.query("INSERT INTO users (firebase_uid, email, password, role, status) VALUES (?, ?, ?, 'company', 'active')", [`uid_${crypto.randomUUID()}`, email, passwordHash]);
      user = { id: created.insertId };
      await conn.query(
        'INSERT INTO companies (user_id, name, industry, website, address, description, logo_url, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, source.name, source.industry, source.website, (jobs[0]?.address || '').slice(0, 255) || null, jobs.find((j) => j.company_description)?.company_description || null, logoUrl || null, careersUrl(source)]
      );
    }
    const [[company]] = await conn.query('SELECT id FROM companies WHERE user_id = ?', [user.id]);
    const [[admin]] = await conn.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");

    const names = [...new Set(jobs.map((j) => j.category))];
    if (names.length) await conn.query('INSERT IGNORE INTO categories (name) VALUES ?', [names.map((n) => [n])]);
    const [categories] = await conn.query('SELECT id, name FROM categories');
    const categoryId = new Map(categories.map((c) => [c.name, c.id]));

    const result = { created: 0, updated: 0, closed: 0 };
    // Doanh nghiệp đã tự sửa hoặc đóng tin thì trạng thái khác approved: giữ nguyên bản của họ
    const content = ['category_id', 'title', 'description', 'requirements', 'benefits', 'job_type', 'location', 'duration_months', 'sessions_per_week', 'skills'];
    for (const j of jobs) {
      const [r] = await conn.query(
        `INSERT INTO jobs (company_id, category_id, title, description, requirements, benefits, job_type, location, duration_months, sessions_per_week, skills,
                           source_url, salary_negotiable, status, reviewed_by, reviewed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE ${content.map((c) => `${c} = IF(status = 'approved', VALUES(${c}), ${c})`).join(', ')}`,
        [company.id, categoryId.get(j.category), j.title, j.description, j.requirements, j.benefits, j.job_type, j.location, j.duration_months, j.sessions_per_week,
          JSON.stringify(j.skills), j.source_url, admin?.id || null, j.posted_at]
      );
      if (r.affectedRows === 1 && r.insertId) result.created += 1; else result.updated += 1;
    }
    if (openUrls.length) {
      const [closed] = await conn.query("UPDATE jobs SET status = 'closed' WHERE company_id = ? AND status = 'approved' AND source_url IS NOT NULL AND source_url NOT IN (?)", [company.id, openUrls]);
      result.closed = closed.affectedRows;
    }
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = { SOURCES, accountEmail, htmlToText, province, pick, fromSmartRecruiters, fromGreenhouse, saveCompany };
