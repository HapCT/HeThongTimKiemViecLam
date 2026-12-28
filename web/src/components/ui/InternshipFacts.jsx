// Các ô thông tin thực tập, đặt trong <dl> của trang chi tiết tin và hộp xem tin. Ô nào trống thì ẩn.
export default function InternshipFacts({ job }) {
  const facts = [
    ['Thời lượng', job.duration_months && `${job.duration_months} tháng`],
    ['Lịch làm', job.sessions_per_week && `${job.sessions_per_week} buổi/tuần`],
    ['Bắt đầu', job.start_date && new Date(job.start_date).toLocaleDateString('vi-VN')],
    ['Báo cáo thực tập', Boolean(job.supports_report) && 'Hỗ trợ dấu và số liệu']
  ];
  return facts.filter(([, value]) => value).map(([label, value]) => (
    <div key={label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  ));
}
