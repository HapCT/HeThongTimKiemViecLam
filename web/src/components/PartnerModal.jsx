import { useState } from 'react';
import { Form, InputNumber, Input, Modal, Switch, message } from 'antd';
import api from '../api/client';

const THIS_YEAR = new Date().getFullYear();

// Admin bật/tắt "Đối tác của khoa" cho một doanh nghiệp, kèm năm ký và ghi chú hiện ở trang công ty.
// company: dòng doanh nghiệp từ /admin/users (company_id, company_name, is_partner, partner_since, partner_note)
export default function PartnerModal({ company, onClose, onSaved }) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const isPartner = Form.useWatch('is_partner', form);

  const save = async (values) => {
    setSaving(true);
    try {
      const res = await api.patch(`/admin/companies/${company.company_id}/partner`, {
        is_partner: Boolean(values.is_partner),
        partner_since: values.is_partner ? values.partner_since ?? null : null,
        partner_note: values.is_partner ? values.partner_note?.trim() || null : null
      });
      message.success(res.message);
      onSaved();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={<span className="display">Đối tác của khoa: {company.company_name}</span>}
      okText="Lưu"
      cancelText="Huỷ"
      confirmLoading={saving}
      onOk={() => form.submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={save}
        initialValues={{
          is_partner: Boolean(company.is_partner),
          partner_since: company.partner_since || THIS_YEAR,
          partner_note: company.partner_note || ''
        }}
      >
        <Form.Item name="is_partner" label="Đã ký thoả thuận nhận thực tập sinh với khoa" valuePropName="checked">
          <Switch />
        </Form.Item>
        {isPartner && (
          <>
            <Form.Item
              name="partner_since"
              label="Năm ký"
              rules={[{ type: 'number', min: 2000, max: THIS_YEAR, message: `Năm ký từ 2000 đến ${THIS_YEAR}` }]}
            >
              <InputNumber min={2000} max={THIS_YEAR} style={{ width: 140 }} />
            </Form.Item>
            <Form.Item name="partner_note" label="Ghi chú hiện trên trang công ty">
              <Input.TextArea rows={3} maxLength={500} showCount placeholder="Ví dụ: Nhận sinh viên thực tập mỗi học kỳ, cử kỹ sư hướng dẫn và gửi phiếu đánh giá về khoa." />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}
