import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, Form, Input, Button, message, Alert, Radio, Spin } from 'antd';
import { SendOutlined, FileTextOutlined } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import './ApplyModal.css';

const { TextArea } = Input;

export default function ApplyModal({ visible, job, onClose, onSuccess }) {
  const { isCandidate, user } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [cvs, setCvs] = useState([]);
  const [loadingCvs, setLoadingCvs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function fetchCVs() {
    setLoadingCvs(true);
    try {
      const res = await api.get('/candidates/cvs');
      if (res?.data) {
        setCvs(res.data);
        const defaultCv = res.data.find((c) => c.is_default);
        if (defaultCv) {
          form.setFieldsValue({ cv_id: defaultCv.id });
        } else if (res.data.length > 0) {
          form.setFieldsValue({ cv_id: res.data[0].id });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCvs(false);
    }
  }

  useEffect(() => {
    if (visible && isCandidate) {
      fetchCVs();
    }
  }, [visible, isCandidate]);

  const handleFinish = async (values) => {
    if (!job?.id) return;
    setSubmitting(true);
    try {
      const res = await api.post('/applications', {
        job_id: job.id,
        cv_id: values.cv_id,
        cover_letter: values.cover_letter
      });
      message.success(res.message || 'Nộp hồ sơ ứng tuyển thành công!');
      form.resetFields();
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      message.error(err.message || 'Lỗi khi nộp hồ sơ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={visible}
      title={
        <div className="apply-modal__head">
          <div className="apply-modal__title display">Nộp hồ sơ ứng tuyển</div>
          <div className="apply-modal__job">
            {job?.title} · {job?.company_name}
          </div>
        </div>
      }
      onCancel={onClose}
      footer={null}
      width={560}
      className="apply-modal"
      destroyOnClose
    >
      {!user ? (
        <div className="apply-modal__notice">
          <Alert
            type="info"
            showIcon
            message="Yêu cầu đăng nhập"
            description="Bạn cần đăng nhập tài khoản Sinh viên (Ứng viên) để nộp hồ sơ ứng tuyển."
          />
          <Button
            type="primary"
            onClick={() => {
              onClose();
              navigate(`/login?redirect=${encodeURIComponent(`/jobs/${job.id}?apply=1`)}`);
            }}
          >
            Đăng nhập để ứng tuyển
          </Button>
        </div>
      ) : !isCandidate ? (
        <div className="apply-modal__notice">
          <Alert
            type="warning"
            showIcon
            message="Yêu cầu vai trò Sinh viên"
            description="Tài khoản hiện tại của bạn không phải vai trò Sinh viên (Ứng viên). Vui lòng đăng nhập bằng tài khoản Sinh viên để nộp hồ sơ."
          />
        </div>
      ) : (
        <Form
          form={form}
          layout="vertical"
          onFinish={handleFinish}
          initialValues={{
            cover_letter: `Kính gửi Ban tuyển dụng ${job?.company_name || 'Quý Công ty'},\nEm là ${user?.candidate_name || user?.full_name || 'Ứng viên'}, sinh viên ${user?.university || 'chuyên ngành Công nghệ thông tin'}. Em rất quan tâm đến vị trí ${job?.title || 'thực tập'} và tin rằng các kỹ năng của mình sẽ đáp ứng tốt yêu cầu công việc. Rất mong có cơ hội trao đổi trực tiếp cùng Quý công ty.`
          }}
          className="apply-modal__form"
        >
          <Form.Item
            name="cv_id"
            label="Chọn CV ứng tuyển"
            rules={[{ required: true, message: 'Vui lòng chọn CV để ứng tuyển' }]}
          >
            {loadingCvs ? (
              <Spin size="small" />
            ) : cvs.length === 0 ? (
              <Alert
                type="info"
                message="Bạn chưa có CV nào"
                description="Hệ thống đã chuẩn bị sẵn CV mẫu cho bạn trong mục Quản lý CV. Bạn có thể nhấn nộp và hệ thống sẽ tự động liên kết."
              />
            ) : (
              <Radio.Group className="apply-modal__cv-group">
                <div className="apply-modal__cv-list">
                  {cvs.map((cv) => (
                    <div
                      key={cv.id}
                      className="apply-modal__cv"
                      onClick={() => form.setFieldsValue({ cv_id: cv.id })}
                    >
                      <Radio value={cv.id} className="apply-modal__cv-radio">
                        <span className="apply-modal__cv-body">
                          <FileTextOutlined className="apply-modal__cv-icon" />
                          <span className="apply-modal__cv-title">{cv.title}</span>
                          <span className="apply-modal__chip">
                            {cv.type === 'uploaded' ? 'Tệp PDF tải lên' : 'CV trực tuyến'}
                          </span>
                          {Boolean(cv.is_default) && (
                            <span className="apply-modal__chip is-default">Mặc định</span>
                          )}
                        </span>
                      </Radio>
                    </div>
                  ))}
                </div>
              </Radio.Group>
            )}
          </Form.Item>

          <Form.Item
            name="cover_letter"
            label="Lời nhắn tới nhà tuyển dụng"
            rules={[{ required: true, message: 'Vui lòng nhập lời nhắn' }]}
          >
            <TextArea
              rows={5}
              placeholder="Nêu ngắn gọn lý do bạn phù hợp với công việc và mục tiêu thực tập của bạn..."
            />
          </Form.Item>

          <div className="apply-modal__actions">
            <Button onClick={onClose}>Huỷ</Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SendOutlined />}
              loading={submitting}
            >
              Gửi hồ sơ
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  );
}
