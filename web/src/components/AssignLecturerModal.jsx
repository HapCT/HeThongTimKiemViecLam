import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal, Select, message } from 'antd';
import api from '../api/client';

const UNASSIGN = 0;

// Khoa phân một giảng viên cho các kỳ thực tập đã chọn
export default function AssignLecturerModal({ ids, lecturers, onClose, onSaved }) {
  const [lecturerId, setLecturerId] = useState(null);
  const [saving, setSaving] = useState(false);
  const active = lecturers.filter((l) => l.status === 'active');

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.post('/internships/assign', { internship_ids: ids, lecturer_id: lecturerId === UNASSIGN ? null : lecturerId });
      message.success(res.message);
      onSaved();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={<span className="display">Phân giảng viên cho {ids.length} sinh viên</span>} okText={lecturerId === UNASSIGN ? 'Bỏ phân công' : 'Phân giảng viên'} cancelText="Huỷ"
      onOk={save} onCancel={onClose} okButtonProps={{ disabled: lecturerId === null, loading: saving }}>
      {active.length === 0 && <p>Chưa có giảng viên nào. Thêm ở trang <Link to="/admin/users">Người dùng</Link>.</p>}
      <Select
        aria-label="Giảng viên"
        style={{ width: '100%' }}
        placeholder="Chọn giảng viên"
        value={lecturerId}
        onChange={setLecturerId}
        showSearch={{ optionFilterProp: 'label' }}
        options={[
          ...active.map((l) => ({ value: l.id, label: `${l.full_name}${l.department ? `, ${l.department}` : ''} (đang nhận ${l.student_count})` })),
          { value: UNASSIGN, label: 'Bỏ phân công' }
        ]}
      />
    </Modal>
  );
}
