// Một bảng nhãn trạng thái cho cả web, thay cho các statusConfig lặp ở từng trang.
// tone: neutral | progress | good | bad | muted (màu nằm trong ui.css)
export const STATUS = {
  application: {
    submitted: { text: 'Chờ duyệt', tone: 'neutral' },
    viewed: { text: 'Đã xem', tone: 'progress' },
    interview: { text: 'Mời phỏng vấn', tone: 'progress' },
    accepted: { text: 'Trúng tuyển', tone: 'good' },
    rejected: { text: 'Từ chối', tone: 'bad' }
  },
  interview: {
    scheduled: { text: 'Chờ diễn ra', tone: 'neutral' },
    confirmed: { text: 'Đã xác nhận', tone: 'progress' },
    declined: { text: 'Ứng viên từ chối', tone: 'bad' },
    cancelled: { text: 'Đã huỷ', tone: 'muted' },
    done: { text: 'Đã phỏng vấn', tone: 'good' }
  },
  job: {
    pending: { text: 'Chờ duyệt', tone: 'neutral' },
    approved: { text: 'Đang đăng', tone: 'good' },
    rejected: { text: 'Bị từ chối', tone: 'bad' },
    closed: { text: 'Đã đóng', tone: 'muted' }
  },
  invitation: {
    pending: { text: 'Chờ trả lời', tone: 'neutral' },
    accepted: { text: 'Đã nhận', tone: 'good' },
    declined: { text: 'Đã từ chối', tone: 'muted' }
  },
  internship: {
    active: { text: 'Đang thực tập', tone: 'progress' },
    pending: { text: 'Chờ xác nhận', tone: 'neutral' },
    completed: { text: 'Hoàn thành', tone: 'good' },
    stopped: { text: 'Đã dừng', tone: 'bad' },
    declined: { text: 'Đã từ chối', tone: 'muted' }
  },
  user: {
    active: { text: 'Hoạt động', tone: 'good' },
    locked: { text: 'Đã khoá', tone: 'bad' }
  }
};

export function statusText(kind, status) {
  return STATUS[kind]?.[status]?.text || status;
}
