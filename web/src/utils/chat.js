import api from '../api/client';

// Mở (hoặc tạo) cuộc trò chuyện của một đơn ứng tuyển rồi chuyển tới trang tin nhắn
export async function openConversation(applicationId, role, navigate) {
  const res = await api.post('/conversations', { application_id: applicationId });
  const base = role === 'company' ? '/company/messages' : '/candidate/messages';
  navigate(`${base}?c=${res.data.id}`);
}
