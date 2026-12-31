// Các cột của bảng jobs dùng cho danh sách: bỏ mô tả, yêu cầu, quyền lợi vì ba cột này chiếm phần lớn dung lượng
// mà danh sách không hiện. Nội dung đầy đủ lấy ở GET /api/jobs/:id. Thêm cột mới vào bảng thì thêm cả ở đây.
const JOB_LIST_COLUMNS = `
  id company_id category_id title duration_months start_date sessions_per_week supports_report
  skills source_url job_type location salary_min salary_max salary_negotiable quantity deadline
  status reject_reason reviewed_by reviewed_at view_count is_deleted created_at updated_at
`.trim().split(/\s+/).map((column) => `j.${column}`).join(', ');

module.exports = { JOB_LIST_COLUMNS };
