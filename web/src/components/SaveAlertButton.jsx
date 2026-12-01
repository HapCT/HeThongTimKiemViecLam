import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Tooltip, message } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import api from '../api/client';

// Mức lương ở trang tìm việc là các khoảng có sẵn; đổi sang min/max như API tìm việc
const SALARY_PRESETS = {
  under_5m: { max_salary: 5000000 },
  '5m_10m': { min_salary: 5000000, max_salary: 10000000 },
  above_10m: { min_salary: 10000000 }
};

// Lưu bộ lọc đang chọn thành cảnh báo: có tin mới khớp thì sinh viên nhận thông báo
export default function SaveAlertButton({ keyword, location, jobType, categoryId, salaryFilter }) {
  const [saving, setSaving] = useState(false);
  const body = {
    keyword: keyword?.trim() || null,
    location: location || null,
    job_type: jobType || null,
    category_id: categoryId ? Number(categoryId) : null,
    ...(SALARY_PRESETS[salaryFilter] || {})
  };
  const empty = Object.values(body).every((v) => v === null || v === undefined);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.post('/job-alerts', body);
      message.success(
        <span>
          {res.message} <Link to="/candidate/saved">Quản lý cảnh báo</Link>
        </span>
      );
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Tooltip title={empty ? 'Chọn ít nhất một bộ lọc (từ khoá, ngành, địa điểm...) rồi lưu' : 'Nhận thông báo khi có tin mới khớp bộ lọc này'}>
      <Button icon={<BellOutlined />} onClick={save} loading={saving} disabled={empty}>
        Báo tôi khi có tin mới
      </Button>
    </Tooltip>
  );
}
