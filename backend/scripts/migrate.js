// Chạy các file SQL trong backend/migrations theo thứ tự tên trên DB đang cấu hình trong .env.
// Các file dùng CREATE TABLE IF NOT EXISTS nên chạy lại nhiều lần vẫn an toàn.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

(async () => {
  const dir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'job_system',
    multipleStatements: true
  });
  for (const file of files) {
    await conn.query(fs.readFileSync(path.join(dir, file), 'utf8'));
    console.log(`✓ ${file}`);
  }
  await conn.end();
})().catch((err) => {
  console.error('❌ Migration lỗi:', err.message);
  process.exit(1);
});
