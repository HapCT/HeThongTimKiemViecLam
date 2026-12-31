import { useNavigate } from 'react-router-dom';
import { Avatar, Button, List, Typography } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { internshipsPath } from '../utils/roles';

const { Text } = Typography;

// Nội dung chuông thông báo, tải khi bấm mở
export default function NotificationList({ notifications, unreadCount, onRead, onReadAll, onClose }) {
  const { user, isCandidate } = useAuth();
  const navigate = useNavigate();

  return (
    <div style={{ width: 340, maxHeight: 420, overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid var(--line-soft)' }}>
        <Text strong>Thông báo ({unreadCount})</Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" onClick={onReadAll} style={{ padding: 0 }}>
            Đánh dấu đã đọc
          </Button>
        )}
      </div>
      <List
        dataSource={notifications}
        locale={{ emptyText: 'Chưa có thông báo nào' }}
        renderItem={(item) => (
          <List.Item
            onClick={() => {
              onRead(item.id);
              if (item.type === 'job' && isCandidate && item.ref_id) {
                onClose();
                navigate(`/jobs/${item.ref_id}`);
              } else if (item.type === 'internship') {
                onClose();
                // Phân nhiều sinh viên một lần thì thông báo không gắn một kỳ cụ thể: mở danh sách
                navigate(isCandidate || !item.ref_id ? internshipsPath(user.role) : `${internshipsPath(user.role)}/${item.ref_id}`);
              } else if (item.type === 'invitation') {
                // Sinh viên: lời mời nhận được; doanh nghiệp: lời mời đã gửi (bị từ chối)
                onClose();
                navigate(isCandidate ? '/candidate/invitations' : '/company/candidates?tab=sent');
              }
            }}
            style={{
              cursor: 'pointer',
              padding: '10px 8px',
              borderRadius: 8,
              background: item.is_read ? 'transparent' : 'var(--pine-tint)',
              marginBottom: 4
            }}
          >
            <List.Item.Meta
              avatar={<Avatar icon={<BellOutlined />} style={{ background: item.is_read ? 'var(--line)' : 'var(--pine)' }} />}
              title={<span style={{ fontSize: 13, fontWeight: item.is_read ? 500 : 700 }}>{item.title}</span>}
              description={<span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{item.body}</span>}
            />
          </List.Item>
        )}
      />
    </div>
  );
}
