// Dời ngày dữ liệu mẫu tới hôm nay, chạy trước buổi demo.
//   npm run refresh-demo                     chỉ xem trước, không ghi
//   npm run refresh-demo -- --yes            ghi vào CSDL trong .env
const { pool } = require('../config/db');
const { shiftDemoDates } = require('../services/demoDates');

const WRITE = process.argv.includes('--yes');

(async () => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { days, counts } = await shiftDemoDates(conn);
    if (days === 0) {
      console.log('Dữ liệu mẫu đang đúng ngày, không cần dời.');
    } else {
      console.log(`Dời ${days} ngày:`, Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(', '));
      const [[open]] = await conn.query("SELECT COUNT(*) AS total, SUM(deadline >= CURDATE()) AS open FROM jobs WHERE source_url IS NULL AND status = 'approved' AND is_deleted = 0");
      console.log(`Sau khi dời: ${open.open}/${open.total} tin mẫu còn hạn nộp.`);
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
