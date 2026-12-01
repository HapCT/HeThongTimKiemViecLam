import './ui.css';

import { STATUS } from '../../utils/statusLabels';

// Nhãn trạng thái thống nhất; danh sách nhãn ở utils/statusLabels.js
export default function StatusTag({ kind, status, children }) {
  const conf = STATUS[kind]?.[status] || { text: status, tone: 'neutral' };
  return <span className={`status-tag status-tag--${conf.tone}`}>{children || conf.text}</span>;
}
