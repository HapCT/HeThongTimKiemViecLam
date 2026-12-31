// Gắn ảnh thật (logo, ảnh bìa, album) vào hồ sơ công ty theo data/company_images.json.
//   npm run company-images                   chỉ xem trước, không ghi
//   npm run company-images -- --yes          ghi vào CSDL trong .env
// File ảnh nằm ở uploads/images (không đưa lên git vì bản quyền thuộc các công ty); nguồn từng ảnh ghi trong file JSON.
//   npm run company-images -- --yes --all    thay cả ảnh công ty tự tải lên (trả về ảnh thật sau khi demo đổi ảnh)
// Không có --all thì chỉ thay ảnh mẫu và ảnh nhập tự động. Chạy lại nhiều lần vẫn an toàn.
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const COMPANIES = require('../data/company_images.json');

const IMAGE_DIR = path.join(__dirname, '..', 'uploads', 'images');
const WRITE = process.argv.includes('--yes');
const ALL = process.argv.includes('--all');
const AUTO = /^\/uploads\/images\/(seed_company|import_logo_|real_)/;

const url = (image) => `/uploads/images/${image.file}`;
const onDisk = (image) => image && fs.existsSync(path.join(IMAGE_DIR, image.file));
const replaceable = (current) => ALL || !current || AUTO.test(current);

(async () => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const item of COMPANIES) {
      const [[company]] = await conn.query('SELECT id, logo_url, cover_url FROM companies WHERE name = ?', [item.company]);
      if (!company) { console.log(`- ${item.company}: chưa có trong CSDL, bỏ qua`); continue; }

      const done = [];
      for (const [column, image] of [['logo_url', item.logo], ['cover_url', item.cover]]) {
        if (!onDisk(image) || !replaceable(company[column])) continue;
        await conn.query(`UPDATE companies SET ${column} = ? WHERE id = ?`, [url(image), company.id]);
        done.push(column === 'logo_url' ? 'logo' : 'ảnh bìa');
      }

      const photos = item.photos.filter(onDisk);
      const [current] = await conn.query('SELECT url FROM company_photos WHERE company_id = ?', [company.id]);
      if (photos.length && current.every((p) => replaceable(p.url))) {
        await conn.query('DELETE FROM company_photos WHERE company_id = ?', [company.id]);
        await conn.query('INSERT INTO company_photos (company_id, url, caption) VALUES ?', [photos.map((p) => [company.id, url(p), p.caption])]);
        done.push(`${photos.length} ảnh album`);
      }
      console.log(`${done.length ? '✓' : '-'} ${item.company}: ${done.join(', ') || 'không có gì để thay'}`);
    }
    if (WRITE) await conn.commit(); else await conn.rollback();
    console.log(WRITE ? 'Đã ghi vào CSDL.' : 'Xem trước, chưa ghi gì (thêm --yes để ghi).');
  } catch (error) {
    await conn.rollback();
    console.error('Lỗi:', error.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
})();
