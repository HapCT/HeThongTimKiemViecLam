// Định dạng thông tin tin tuyển dụng dùng chung cho thẻ tin, trang chi tiết, trang chủ

const toMillion = (v) => (Number(v) / 1000000).toLocaleString('vi-VN');

export function formatSalary(job) {
  if (job.salary_negotiable) return 'Thỏa thuận';
  if (job.salary_min && job.salary_max) return `${toMillion(job.salary_min)}–${toMillion(job.salary_max)} triệu`;
  if (job.salary_min) return `Từ ${toMillion(job.salary_min)} triệu`;
  if (job.salary_max) return `Tới ${toMillion(job.salary_max)} triệu`;
  return 'Thỏa thuận';
}

export const JOB_TYPE_LABELS = {
  internship: 'Thực tập',
  full_time: 'Toàn thời gian',
  part_time: 'Bán thời gian'
};

export const APPLICATION_STATUS_LABELS = {
  submitted: 'Đã nộp',
  viewed: 'Đã được xem',
  interview: 'Hẹn phỏng vấn',
  accepted: 'Trúng tuyển',
  rejected: 'Chưa phù hợp'
};
