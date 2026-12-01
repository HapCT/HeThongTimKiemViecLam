// Phải khớp với APPLICATION_STATUS_TRANSITIONS trong backend/controllers/applicationController.js.
// Backend vẫn là nơi kiểm tra cuối cùng; bảng này chỉ để giao diện không đưa ra lựa chọn sẽ bị từ chối.
export const APPLICATION_STATUS_TRANSITIONS = {
  submitted: ['viewed', 'interview', 'rejected'],
  viewed: ['interview', 'accepted', 'rejected'],
  interview: ['accepted', 'rejected'],
  accepted: [],
  rejected: []
};

export function getNextStatuses(status) {
  return APPLICATION_STATUS_TRANSITIONS[status] || [];
}

// Đặt lịch phỏng vấn được khi hồ sơ chưa có kết quả cuối (kể cả đổi lịch khi đang "interview").
export function canScheduleInterview(status) {
  return ['submitted', 'viewed', 'interview'].includes(status);
}
