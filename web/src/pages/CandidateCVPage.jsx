import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Button,
  Row,
  Col,
  Modal,
  Form,
  Input,
  Typography,
  Popconfirm,
  message,
  Checkbox,
  Skeleton,
  Avatar,
  Upload
} from 'antd';
import {
  FileTextOutlined,
  PlusOutlined,
  DeleteOutlined,
  EyeOutlined,
  DownloadOutlined,
  UploadOutlined,
  FilePdfOutlined,
  EditOutlined,
  PaperClipOutlined,
  CheckCircleOutlined,
  UserOutlined
} from '@ant-design/icons';
import api from '../api/client';
import { shrinkImage } from '../utils/shrinkImage';
import { useAuth } from '../context/AuthContext';
import { downloadCVAsPDF, cvShowsPhoto } from '../utils/cvExporter';
import { fetchProtectedCvBlobUrl, openProtectedCvInNewTab } from '../api/fileHelper';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import './CandidateCVPage.css';

const { Paragraph } = Typography;
const { TextArea } = Input;

export default function CandidateCVPage() {
  const { user, refreshUser } = useAuth();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [cvs, setCvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingCV, setEditingCV] = useState(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [previewCV, setPreviewCV] = useState(null);
  const [cvBlobUrl, setCvBlobUrl] = useState(null);
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [updating, setUpdating] = useState(false);

  const fetchCVs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/candidates/cvs');
      if (res?.data) {
        setCvs(res.data);
        // Tới từ nút "Sửa CV này" của chatbot: mở sẵn hộp sửa đúng CV
        const editId = searchParams.get('edit');
        if (editId) {
          const cv = res.data.find((c) => String(c.id) === editId);
          if (cv) (cv.type === 'uploaded' ? openUploadModal : openEditModal)(cv);
          setSearchParams({}, { replace: true });
        }
      }
    } catch (err) {
      console.error(err);
      message.error(err.message || 'Không thể tải danh sách CV, vui lòng thử lại');
    } finally {
      setLoading(false);
    }
  };

  const editParam = searchParams.get('edit');
  useEffect(() => {
    fetchCVs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam]);

  useEffect(() => {
    let active = true;
    let blobUrl = null;
    if (previewCV?.file_url) {
      fetchProtectedCvBlobUrl(previewCV.file_url)
        .then((url) => {
          if (active) {
            blobUrl = url;
            setCvBlobUrl(url);
          } else {
            URL.revokeObjectURL(url);
          }
        })
        .catch((err) => {
          if (active) {
            setCvBlobUrl(null);
            message.error(err.message);
          }
        });
    } else {
      setCvBlobUrl(null);
    }
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [previewCV]);
  
  // Upload CV states (dùng chung cho tải lên mới và sửa CV tải lên)
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadIsDefault, setUploadIsDefault] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editingFileCV, setEditingFileCV] = useState(null); // null = tải lên CV mới
  // Tăng mỗi lần mở hộp để ô chọn tệp dựng lại, không còn tệp của lần trước (antd giữ nội dung hộp khi đóng)
  const [uploadSession, setUploadSession] = useState(0);

  const openUploadModal = (cv = null) => {
    setEditingFileCV(cv);
    setUploadFile(null);
    setUploadTitle(cv?.title || '');
    setUploadIsDefault(Boolean(cv?.is_default));
    setUploadSession((n) => n + 1);
    setUploadModalOpen(true);
  };

  const closeUploadModal = () => {
    setUploadModalOpen(false);
    setEditingFileCV(null);
  };

  const handleSetDefault = async (cvId) => {
    try {
      await api.patch(`/candidates/cvs/${cvId}/default`);
      message.success('Đã chọn làm CV mặc định');
      fetchCVs();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleDelete = async (cvId) => {
    try {
      await api.delete(`/candidates/cvs/${cvId}`);
      message.success('Đã xóa CV thành công');
      fetchCVs();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleCreateCV = async (values) => {
    setSubmitting(true);
    try {
      const cvContent = {
        fullName: values.fullName || user?.candidate_name || user?.full_name || 'Ứng viên',
        email: values.email || user?.email,
        phone: values.phone || user?.phone || '',
        objective: values.objective,
        education: [
          {
            school: values.school || user?.university || 'Trường Đại học',
            major: values.major || user?.major || '',
            gpa: values.gpa || (user?.gpa ? String(user.gpa) : '')
          }
        ],
        skills: values.skills ? values.skills.split(',').map((s) => s.trim()) : [],
        projects: [
          {
            name: values.projectName || 'Dự án thực tế',
            role: 'Developer',
            tech: values.projectTech || ''
          }
        ],
        showPhoto: values.showPhoto !== false
      };

      await api.post('/candidates/cvs', {
        title: values.title,
        type: 'created',
        content: cvContent,
        is_default: values.is_default ? 1 : 0
      });

      message.success('Tạo CV mới thành công');
      setCreateModalOpen(false);
      form.resetFields();
      fetchCVs();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (cv) => {
    setEditingCV(cv);
    let content = {};
    if (typeof cv.content === 'object' && cv.content !== null) {
      content = cv.content;
    } else if (typeof cv.content === 'string') {
      try {
        content = JSON.parse(cv.content);
      } catch {
        content = {};
      }
    }

    editForm.setFieldsValue({
      title: cv.title,
      fullName: content.fullName || user?.candidate_name || user?.full_name || '',
      email: content.email || user?.email || '',
      phone: content.phone || user?.phone || '',
      objective: content.objective || '',
      school: content.education?.[0]?.school || user?.university || '',
      major: content.education?.[0]?.major || user?.major || '',
      gpa: content.education?.[0]?.gpa || (user?.gpa ? String(user.gpa) : ''),
      skills: Array.isArray(content.skills) ? content.skills.join(', ') : '',
      projectName: content.projects?.[0]?.name || '',
      projectTech: content.projects?.[0]?.tech || '',
      showPhoto: cvShowsPhoto(content),
      is_default: Boolean(cv.is_default)
    });
    setEditModalOpen(true);
  };

  const handleUpdateCV = async (values) => {
    if (!editingCV) return;
    setUpdating(true);
    try {
      const cvContent = {
        fullName: values.fullName || user?.candidate_name || user?.full_name || 'Ứng viên',
        email: values.email || user?.email,
        phone: values.phone || user?.phone || '',
        objective: values.objective,
        education: [
          {
            school: values.school || user?.university || 'Trường Đại học',
            major: values.major || user?.major || '',
            gpa: values.gpa || ''
          }
        ],
        skills: values.skills ? values.skills.split(',').map((s) => s.trim()) : [],
        projects: [
          {
            name: values.projectName || 'Dự án thực tế',
            role: 'Developer',
            tech: values.projectTech || ''
          }
        ],
        showPhoto: values.showPhoto !== false
      };

      await api.put(`/candidates/cvs/${editingCV.id}`, {
        title: values.title,
        content: cvContent,
        is_default: values.is_default ? 1 : 0
      });

      message.success('Cập nhật CV thành công!');
      setEditModalOpen(false);
      setEditingCV(null);
      editForm.resetFields();
      fetchCVs();
    } catch (err) {
      message.error(err.message || 'Lỗi khi cập nhật CV');
    } finally {
      setUpdating(false);
    }
  };

  // Sửa CV tải lên: thay tệp (nếu chọn) rồi lưu tên và mặc định.
  // CV đã dùng ứng tuyển thì máy chủ giữ bản cũ và trả id CV mới.
  const handleUpdateFileCV = async () => {
    const title = uploadTitle.trim();
    if (!title) {
      message.warning('Vui lòng nhập tên CV');
      return;
    }
    setUploading(true);
    try {
      let targetId = editingFileCV.id;
      if (uploadFile) {
        const formData = new FormData();
        formData.append('file', uploadFile);
        const res = await api.put(`/candidates/cvs/${editingFileCV.id}/file`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        targetId = res.data.id;
        if (res.data.created_new) message.info({ content: res.message, duration: 6 });
      }
      await api.put(`/candidates/cvs/${targetId}`, { title, is_default: uploadIsDefault ? 1 : 0 });
      message.success('Đã lưu CV');
      closeUploadModal();
      fetchCVs();
    } catch (err) {
      message.error(err.message || 'Lỗi khi cập nhật CV');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadCV = async () => {
    if (editingFileCV) return handleUpdateFileCV();
    if (!uploadFile) {
      message.warning('Vui lòng chọn tệp CV (PDF/Word)');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('title', uploadTitle.trim() || uploadFile.name.replace(/\.[^/.]+$/, ''));
      formData.append('is_default', uploadIsDefault ? '1' : '0');

      await api.post('/candidates/cvs/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      message.success('Tải lên tệp CV thành công!');
      closeUploadModal();
      setUploadFile(null);
      setUploadTitle('');
      setUploadIsDefault(false);
      fetchCVs();
    } catch (err) {
      message.error(err.message || 'Lỗi khi tải lên CV');
    } finally {
      setUploading(false);
    }
  };

  const parseCVContent = (cv) => {
    if (!cv?.content) return {};
    if (typeof cv.content === 'object') return cv.content;
    try {
      return JSON.parse(cv.content);
    } catch {
      return {};
    }
  };

  const exportOwner = {
    fullName: user?.candidate_name || user?.full_name,
    email: user?.email,
    phone: user?.phone,
    avatarUrl: user?.avatar_url
  };

  // Ảnh trong CV là ảnh đại diện hồ sơ: tải ở đây thì đổi cho mọi CV
  const uploadPhoto = async ({ file, onSuccess, onError }) => {
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('image', await shrinkImage(file, 800));
      await api.post('/candidates/upload-avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
      message.success('Đã cập nhật ảnh. Ảnh dùng chung cho mọi CV và hồ sơ.');
      onSuccess();
    } catch (err) {
      message.error(err.message || 'Không tải được ảnh');
      onError(err);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const beforePhotoUpload = (file) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      message.error('Ảnh phải là JPG, PNG hoặc WEBP');
      return Upload.LIST_IGNORE;
    }
    if (file.size > 2 * 1024 * 1024) {
      message.error('Ảnh tối đa 2 MB');
      return Upload.LIST_IGNORE;
    }
    return true;
  };

  // Khối ảnh trong hộp tạo/sửa CV
  const renderPhotoField = () => (
    <div className="cv-photo-field">
      <Avatar shape="square" size={72} src={user?.avatar_url || undefined} icon={<UserOutlined />} />
      <div className="cv-photo-field__body">
        <Form.Item name="showPhoto" valuePropName="checked" noStyle>
          <Checkbox>Hiện ảnh trong CV</Checkbox>
        </Form.Item>
        <span className="cv-photo-field__note">Dùng ảnh đại diện trong hồ sơ. Đổi ảnh ở đây thì mọi CV đều đổi theo.</span>
        <Upload name="image" accept=".jpg,.jpeg,.png,.webp" showUploadList={false} beforeUpload={beforePhotoUpload} customRequest={uploadPhoto}>
          <Button size="small" icon={<UploadOutlined />} loading={uploadingPhoto}>
            {user?.avatar_url ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </Button>
        </Upload>
      </div>
    </div>
  );

  const openFile = (fileUrl) => openProtectedCvInNewTab(fileUrl).catch((err) => message.error(err.message));

  // Hai biểu mẫu tạo và sửa CV dùng chung các ô nhập này
  const renderCVFields = (labels) => (
    <>
      <Form.Item
        name="title"
        label="Tiêu đề CV"
        rules={[{ required: true, message: 'Vui lòng nhập tên CV' }]}
      >
        <Input placeholder="VD: CV Lập trình viên Fullstack Developer" />
      </Form.Item>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="fullName" label="Họ tên hiển thị">
            <Input placeholder={labels.fullNamePlaceholder} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="phone" label="Số điện thoại">
            <Input placeholder={labels.phonePlaceholder} />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item
        name="objective"
        label="Mục tiêu nghề nghiệp"
        rules={[{ required: true, message: 'Vui lòng nhập mục tiêu' }]}
        initialValue={labels.objectiveInitial}
      >
        <TextArea rows={3} />
      </Form.Item>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="school" label={labels.school}>
            <Input />
          </Form.Item>
        </Col>
        <Col xs={16} sm={8}>
          <Form.Item name="major" label={labels.major}>
            <Input />
          </Form.Item>
        </Col>
        <Col xs={8} sm={4}>
          <Form.Item name="gpa" label="GPA">
            <Input />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item name="skills" label="Kỹ năng chuyên môn (cách nhau bởi dấu phẩy)">
        <Input placeholder={labels.skillsPlaceholder} />
      </Form.Item>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="projectName" label={labels.projectName}>
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="projectTech" label="Công nghệ sử dụng">
            <Input />
          </Form.Item>
        </Col>
      </Row>
    </>
  );

  return (
    <div className="page">
      <div className="app-container">
        <PageHeader
          title="CV của tôi"
          description="Tạo CV ngay trên web hoặc tải lên tệp có sẵn. CV mặc định được chọn sẵn mỗi khi bạn ứng tuyển."
          actions={
            <>
              <Button size="large" icon={<UploadOutlined />} onClick={() => openUploadModal()}>
                Tải lên CV (PDF/Word)
              </Button>
              <Button size="large" type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalOpen(true)}>
                Tạo CV trực tuyến
              </Button>
            </>
          }
        />

        {loading && cvs.length === 0 && <Skeleton active paragraph={{ rows: 6 }} title={false} />}

        {!loading && cvs.length === 0 && (
          <EmptyState
            title="Bạn chưa có CV nào"
            description="Cần ít nhất một CV để nộp hồ sơ. Tạo nhanh trên web từ thông tin hồ sơ sinh viên, hoặc tải lên tệp PDF/Word có sẵn."
            action={
              <div className="cv-page__empty-actions">
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalOpen(true)}>
                  Tạo CV trực tuyến
                </Button>
                <Button icon={<UploadOutlined />} onClick={() => openUploadModal()}>
                  Tải lên CV có sẵn
                </Button>
              </div>
            }
          />
        )}

        {/* Danh sách CV */}
        {cvs.length > 0 && (
          <div className="cv-page__grid">
            {cvs.map((cv) => {
              const isUploaded = cv.type === 'uploaded';
              const content = !isUploaded ? parseCVContent(cv) : {};
              return (
                <article key={cv.id} className={`cv-card${cv.is_default ? ' is-default' : ''}`}>
                  <div className="cv-card__head">
                    <span className="cv-card__icon" aria-hidden="true">
                      {isUploaded ? <FilePdfOutlined /> : <FileTextOutlined />}
                    </span>
                    <div className="cv-card__titles">
                      <span className="cv-card__type">
                        {isUploaded ? 'Tệp CV đã tải lên (PDF/Word)' : 'CV tạo trực tuyến'}
                      </span>
                      <h3 className="cv-card__title display">{cv.title}</h3>
                      <span className="cv-card__time">
                        Cập nhật lúc {new Date(cv.updated_at || cv.created_at).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    {Boolean(cv.is_default) && (
                      <span className="status-tag status-tag--good cv-card__default">CV mặc định</span>
                    )}
                  </div>

                  {isUploaded ? (
                    <div className="cv-card__file">
                      <span>
                        <PaperClipOutlined /> Tệp đính kèm:{' '}
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            openFile(cv.file_url);
                          }}
                        >
                          {cv.file_url ? cv.file_url.split('/').pop() : 'Xem file CV'}
                        </a>
                      </span>
                      <span className="cv-card__file-note">
                        Định dạng sẵn sàng để nộp hồ sơ trực tiếp tới nhà tuyển dụng.
                      </span>
                    </div>
                  ) : (
                    <>
                      {content.objective && (
                        <Paragraph ellipsis={{ rows: 2 }} className="cv-card__objective">
                          {content.objective}
                        </Paragraph>
                      )}

                      {content.skills && content.skills.length > 0 && (
                        <div className="cv-card__skills">
                          {content.skills.slice(0, 5).map((skill, idx) => (
                            <span key={idx} className="cv-chip">{skill}</span>
                          ))}
                          {content.skills.length > 5 && (
                            <span className="cv-chip cv-chip--more">+{content.skills.length - 5}</span>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  <div className="cv-card__actions">
                    <div className="cv-card__buttons">
                      <Button icon={<EyeOutlined />} onClick={() => setPreviewCV(cv)}>
                        Xem chi tiết
                      </Button>

                      {isUploaded ? (
                        <Button icon={<DownloadOutlined />} onClick={() => openFile(cv.file_url)}>
                          Mở tệp PDF
                        </Button>
                      ) : (
                        <Button icon={<DownloadOutlined />} onClick={() => downloadCVAsPDF(cv, exportOwner)}>
                          Tải về PDF
                        </Button>
                      )}

                      <Button
                        icon={<EditOutlined />}
                        onClick={() => (isUploaded ? openUploadModal(cv) : openEditModal(cv))}
                      >
                        Sửa
                      </Button>

                      {!cv.is_default && (
                        <Button type="link" onClick={() => handleSetDefault(cv.id)}>
                          Đặt làm mặc định
                        </Button>
                      )}
                    </div>

                    <Popconfirm
                      title="Xóa CV này?"
                      description="Hành động này không thể hoàn tác nếu CV chưa được dùng để ứng tuyển."
                      onConfirm={() => handleDelete(cv.id)}
                      okText="Xóa"
                      cancelText="Hủy"
                    >
                      <Button type="text" danger icon={<DeleteOutlined />} aria-label={`Xoá CV ${cv.title}`} />
                    </Popconfirm>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Tạo CV */}
      <Modal
        open={createModalOpen}
        title={<span className="display cv-modal__title">Tạo CV trực tuyến mới</span>}
        onCancel={() => setCreateModalOpen(false)}
        footer={null}
        width={680}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateCV}
          initialValues={{
            fullName: user?.candidate_name || user?.full_name || '',
            email: user?.email,
            phone: user?.phone || '',
            school: user?.university || 'Trường Đại học Sư phạm Kỹ thuật Hưng Yên (UTEHY)',
            major: user?.major || 'Công nghệ thông tin',
            gpa: user?.gpa ? String(user.gpa) : '3.5',
            skills: 'JavaScript, TypeScript, React.js, Node.js, MySQL, Git',
            projectName: 'Dự án thực tập tốt nghiệp',
            projectTech: 'React, Node.js, MySQL',
            showPhoto: true,
            is_default: true
          }}
          className="cv-modal__form"
        >
          {renderPhotoField()}
          {renderCVFields({
            objectiveInitial:
              'Mong muốn tìm kiếm cơ hội thực tập vị trí Lập trình viên để áp dụng kiến thức Kỹ thuật phần mềm vào dự án doanh nghiệp thực tế.',
            school: 'Trường đào tạo',
            major: 'Ngành học',
            projectName: 'Dự án tiêu biểu',
            skillsPlaceholder: 'HTML, CSS, React, Node.js, MySQL...'
          })}

          {/* Phải có ô này thì onFinish mới nhận is_default (trước đây chỉ đặt trong initialValues nên luôn bị bỏ qua) */}
          <Form.Item name="is_default" valuePropName="checked">
            <Checkbox>Đặt làm CV mặc định</Checkbox>
          </Form.Item>

          <div className="cv-modal__footer">
            <Button onClick={() => setCreateModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              Tạo CV
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Sửa CV */}
      <Modal
        open={editModalOpen}
        title={<span className="display cv-modal__title">Chỉnh sửa CV trực tuyến</span>}
        onCancel={() => {
          setEditModalOpen(false);
          setEditingCV(null);
        }}
        footer={null}
        width={680}
      >
        <Form form={editForm} layout="vertical" onFinish={handleUpdateCV} className="cv-modal__form">
          {renderPhotoField()}
          {renderCVFields({
            fullNamePlaceholder: 'Họ và tên...',
            phonePlaceholder: 'Số điện thoại liên hệ...',
            school: 'Trường học',
            major: 'Chuyên ngành',
            projectName: 'Tên dự án nổi bật'
          })}

          <Form.Item name="is_default" valuePropName="checked">
            <Checkbox>Đặt làm CV mặc định</Checkbox>
          </Form.Item>

          <div className="cv-modal__footer">
            <Button onClick={() => { setEditModalOpen(false); setEditingCV(null); }}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={updating}>
              Lưu thay đổi
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Xem trước CV */}
      <Modal
        open={Boolean(previewCV)}
        title={<span className="display cv-modal__title">Xem trước CV</span>}
        onCancel={() => setPreviewCV(null)}
        footer={[
          <Button key="close" onClick={() => setPreviewCV(null)}>
            Đóng
          </Button>,
          previewCV && (
            <Button
              key="download"
              type="primary"
              icon={<DownloadOutlined />}
              onClick={() => downloadCVAsPDF(previewCV, exportOwner)}
            >
              Tải CV về máy (PDF)
            </Button>
          )
        ]}
        width={820}
        className="cv-preview-modal"
      >
        {previewCV && previewCV.type === 'uploaded' ? (
          <div className="cv-preview__file">
            <div className="cv-preview__file-head">
              <strong>Tệp CV tải lên: {previewCV.title}</strong>
              <span>Hệ thống đã lưu tệp CV của bạn sẵn sàng để ứng tuyển trực tiếp tới doanh nghiệp.</span>
            </div>
            <iframe
              src={cvBlobUrl || ''}
              title="Preview CV"
              width="100%"
              className="cv-preview__frame"
            />
            <div>
              <Button icon={<DownloadOutlined />} onClick={() => openFile(previewCV.file_url)}>
                Mở tệp PDF trong tab mới
              </Button>
            </div>
          </div>
        ) : (
          previewCV && (() => {
            const content = parseCVContent(previewCV);
            return (
              <div className="cv-sheet">
                <header className={`cv-sheet__head${cvShowsPhoto(content) && user?.avatar_url ? ' has-photo' : ''}`}>
                  {cvShowsPhoto(content) && user?.avatar_url && (
                    <img className="cv-sheet__photo" src={user.avatar_url} alt="" />
                  )}
                  <h2 className="cv-sheet__name display">{content.fullName || user?.candidate_name || 'Chưa có họ tên'}</h2>
                  <div className="cv-sheet__role">{previewCV.title}</div>
                  <div className="cv-sheet__contact">
                    <span>Email: <b>{content.email || user?.email}</b></span>
                    <span>SĐT: <b>{content.phone || user?.phone}</b></span>
                  </div>
                </header>

                {content.objective && (
                  <section className="cv-sheet__section">
                    <h3 className="cv-sheet__heading display">Mục tiêu nghề nghiệp</h3>
                    <p className="cv-sheet__text">{content.objective}</p>
                  </section>
                )}

                {content.education && (
                  <section className="cv-sheet__section">
                    <h3 className="cv-sheet__heading display">Học vấn & Bằng cấp</h3>
                    {content.education.map((edu, idx) => (
                      <div key={idx} className="cv-sheet__item">
                        <div className="cv-sheet__item-title">{edu.school}</div>
                        <div className="cv-sheet__item-sub">
                          Chuyên ngành: {edu.major} {edu.gpa ? `• GPA: ${edu.gpa}` : ''}
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {content.skills && content.skills.length > 0 && (
                  <section className="cv-sheet__section">
                    <h3 className="cv-sheet__heading display">Kỹ năng chuyên môn</h3>
                    <div className="cv-card__skills">
                      {content.skills.map((s, idx) => (
                        <span key={idx} className="cv-chip">{s}</span>
                      ))}
                    </div>
                  </section>
                )}

                {content.projects && (
                  <section className="cv-sheet__section">
                    <h3 className="cv-sheet__heading display">Dự án tiêu biểu</h3>
                    {content.projects.map((proj, idx) => (
                      <div key={idx} className="cv-sheet__item cv-sheet__item--boxed">
                        <div className="cv-sheet__item-title">{proj.name}</div>
                        <div className="cv-sheet__item-sub">
                          Vai trò: {proj.role} • Công nghệ: <span className="cv-sheet__tech">{proj.tech}</span>
                        </div>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            );
          })()
        )}
      </Modal>

      {/* Tải lên CV */}
      <Modal
        open={uploadModalOpen}
        title={
          <span className="display cv-modal__title">
            {editingFileCV ? 'Sửa CV tải lên' : 'Tải lên CV có sẵn (PDF / Word)'}
          </span>
        }
        onCancel={closeUploadModal}
        footer={[
          <Button key="cancel" onClick={closeUploadModal}>Hủy</Button>,
          <Button key="submit" type="primary" loading={uploading} onClick={handleUploadCV}>
            {editingFileCV ? 'Lưu thay đổi' : 'Tải lên CV'}
          </Button>
        ]}
      >
        <div className="cv-upload">
          <label className="cv-upload__field">
            <span className="cv-upload__label">Tên / tiêu đề CV</span>
            <Input
              placeholder="Ví dụ: CV Frontend Developer"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
          </label>

          <label className="cv-upload__field">
            <span className="cv-upload__label">
              {editingFileCV
                ? 'Thay tệp mới (không bắt buộc; PDF, DOC, DOCX, tối đa 5 MB)'
                : 'Chọn tệp từ máy tính (PDF, DOC, DOCX, tối đa 5 MB)'}
            </span>
            <input
              key={uploadSession}
              type="file"
              accept=".pdf,.doc,.docx"
              className="cv-upload__input"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  setUploadFile(e.target.files[0]);
                  if (!uploadTitle && !editingFileCV) {
                    setUploadTitle(e.target.files[0].name.replace(/\.[^/.]+$/, ''));
                  }
                }
              }}
            />
            {editingFileCV && !uploadFile && editingFileCV.file_url && (
              <span className="cv-upload__picked">
                <PaperClipOutlined /> Tệp hiện tại: {editingFileCV.file_url.split('/').pop()}
              </span>
            )}
            {uploadFile && (
              <span className="cv-upload__picked">
                <CheckCircleOutlined /> Đã chọn: {uploadFile.name} ({(uploadFile.size / 1024 / 1024).toFixed(2)} MB)
              </span>
            )}
          </label>

          <Checkbox
            checked={uploadIsDefault}
            onChange={(e) => setUploadIsDefault(e.target.checked)}
          >
            Đặt làm CV mặc định khi ứng tuyển việc làm
          </Checkbox>
        </div>
      </Modal>
    </div>
  );
}
