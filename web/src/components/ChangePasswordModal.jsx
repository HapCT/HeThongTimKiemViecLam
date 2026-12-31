import { useState } from 'react';
import { Button, Modal, Form, Input, message } from 'antd';
import { KeyOutlined, LockOutlined } from '@ant-design/icons';
import api from '../api/client';

// Form đổi mật khẩu, tải khi bấm mở. Đóng là xoá nội dung đã nhập.
export default function ChangePasswordModal({ open, onClose }) {
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdForm] = Form.useForm();

  const handleChangePassword = async (values) => {
    if (values.newPassword !== values.confirmPassword) {
      message.error('Mật khẩu xác nhận không trùng khớp');
      return;
    }
    setChangingPwd(true);
    try {
      const res = await api.put('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword
      });
      message.success(res.message || 'Đổi mật khẩu thành công!');
      onClose();
    } catch (err) {
      message.error(err.message || 'Lỗi khi đổi mật khẩu');
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyOutlined style={{ color: 'var(--pine)' }} />
          <span>Đổi mật khẩu tài khoản</span>
        </div>
      }
      onCancel={onClose}
      footer={null}
      destroyOnClose
    >
      <Form
        form={pwdForm}
        preserve={false}
        layout="vertical"
        onFinish={handleChangePassword}
        style={{ marginTop: 16 }}
      >
        <Form.Item
          name="currentPassword"
          label="Mật khẩu hiện tại"
          rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại' }]}
        >
          <Input.Password
            prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
            placeholder="Nhập mật khẩu hiện tại..."
          />
        </Form.Item>

        <Form.Item
          name="newPassword"
          label="Mật khẩu mới (tối thiểu 6 ký tự)"
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu mới' },
            { min: 6, message: 'Mật khẩu phải có từ 6 ký tự trở lên' }
          ]}
        >
          <Input.Password
            prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
            placeholder="Nhập mật khẩu mới..."
          />
        </Form.Item>

        <Form.Item
          name="confirmPassword"
          label="Xác nhận mật khẩu mới"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Vui lòng xác nhận mật khẩu mới' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('newPassword') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error('Mật khẩu xác nhận không khớp!'));
              }
            })
          ]}
        >
          <Input.Password
            prefix={<LockOutlined style={{ color: 'var(--ink-3)' }} />}
            placeholder="Nhập lại mật khẩu mới..."
          />
        </Form.Item>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
          <Button onClick={onClose}>Hủy</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={changingPwd}
            style={{ background: 'var(--pine)' }}
          >
            Cập nhật mật khẩu
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
