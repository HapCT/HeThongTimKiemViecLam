import { useState } from 'react';
import { Form, Input, Modal, message } from 'antd';
import api from '../api/client';

// Khoa tạo tài khoản giảng viên; giảng viên tự đổi mật khẩu sau khi đăng nhập
export default function CreateLecturerModal({ onClose, onSaved }) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const save = async (values) => {
    setSaving(true);
    try {
      const res = await api.post('/admin/lecturers', values);
      message.success(res.message);
      onSaved();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={<span className="display">Thêm giảng viên</span>} okText="Tạo tài khoản" cancelText="Huỷ" confirmLoading={saving} onOk={() => form.submit()} onCancel={onClose}>
      <Form form={form} layout="vertical" onFinish={save} autoComplete="off">
        <Form.Item name="full_name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên giảng viên' }]}>
          <Input maxLength={150} placeholder="Ví dụ: ThS. Nguyễn Văn A" />
        </Form.Item>
        <Form.Item name="email" label="Email đăng nhập" rules={[{ required: true, message: 'Nhập email' }, { type: 'email', message: 'Email không đúng định dạng' }]}>
          <Input maxLength={255} />
        </Form.Item>
        <Form.Item name="password" label="Mật khẩu ban đầu" extra="Gửi mật khẩu này cho giảng viên và nhắc họ đổi trong menu tài khoản." rules={[{ required: true, message: 'Nhập mật khẩu' }, { min: 6, message: 'Mật khẩu cần ít nhất 6 ký tự' }]}>
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item name="department" label="Bộ môn"><Input maxLength={150} /></Form.Item>
        <Form.Item name="phone" label="Số điện thoại"><Input maxLength={20} /></Form.Item>
      </Form>
    </Modal>
  );
}
