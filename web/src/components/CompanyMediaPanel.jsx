import { useEffect, useState } from 'react';
import { Button, Image, Input, Popconfirm, Upload, message } from 'antd';
import { DeleteOutlined, PictureOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import api from '../api/client';
import { shrinkImage } from '../utils/shrinkImage';
import './CompanyMediaPanel.css';

const MAX_PHOTOS = 8;
const MAX_MB = 2;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const checkImage = (file) => {
  if (!TYPES.includes(file.type)) {
    message.error('Ảnh phải là JPG, PNG hoặc WEBP');
    return Upload.LIST_IGNORE;
  }
  if (file.size > MAX_MB * 1024 * 1024) {
    message.error(`Ảnh tối đa ${MAX_MB} MB`);
    return Upload.LIST_IGNORE;
  }
  return true;
};

const postImage = async (url, file, fields = {}) => {
  const form = new FormData();
  form.append('image', await shrinkImage(file, 1600));
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  return api.post(url, form, { headers: { 'Content-Type': 'multipart/form-data' } });
};

// Ảnh bìa + album ảnh của doanh nghiệp, hiện ở trang công ty mà sinh viên xem
export default function CompanyMediaPanel({ companyId, coverUrl, onCoverChange }) {
  const [photos, setPhotos] = useState([]);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(''); // 'cover' | 'photo' | id ảnh đang xoá

  // Album lấy từ trang công ty công khai; bỏ kết quả nếu khối đã đóng trước khi tải xong
  useEffect(() => {
    if (!companyId) return undefined;
    let alive = true;
    api.get(`/companies/${companyId}`)
      .then((res) => { if (alive) setPhotos(res.data?.photos || []); })
      .catch((err) => { if (alive) message.error(err.message || 'Không tải được album'); });
    return () => { alive = false; };
  }, [companyId]);

  const uploadCover = async ({ file, onSuccess, onError }) => {
    setBusy('cover');
    try {
      await postImage('/companies/upload-cover', file);
      await onCoverChange();
      message.success('Đã cập nhật ảnh bìa');
      onSuccess();
    } catch (err) {
      message.error(err.message || 'Không tải được ảnh bìa');
      onError(err);
    } finally {
      setBusy('');
    }
  };

  const uploadPhoto = async ({ file, onSuccess, onError }) => {
    setBusy('photo');
    try {
      const res = await postImage('/companies/photos', file, caption.trim() ? { caption: caption.trim() } : {});
      setPhotos((list) => [...list, res.data]);
      setCaption('');
      message.success('Đã thêm ảnh vào album');
      onSuccess();
    } catch (err) {
      message.error(err.message || 'Không thêm được ảnh');
      onError(err);
    } finally {
      setBusy('');
    }
  };

  const removePhoto = async (photo) => {
    setBusy(photo.id);
    try {
      await api.delete(`/companies/photos/${photo.id}`);
      setPhotos((list) => list.filter((p) => p.id !== photo.id));
    } catch (err) {
      message.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const full = photos.length >= MAX_PHOTOS;

  return (
    <section className="panel media-panel">
      <h2 className="panel__title">Ảnh bìa</h2>
      <div className="media-panel__cover">
        {coverUrl ? (
          <img src={coverUrl} alt="Ảnh bìa hiện tại" />
        ) : (
          <div className="media-panel__cover-empty"><PictureOutlined /> Chưa có ảnh bìa</div>
        )}
      </div>
      <div className="media-panel__row">
        <Upload accept=".jpg,.jpeg,.png,.webp" showUploadList={false} beforeUpload={checkImage} customRequest={uploadCover}>
          <Button icon={<UploadOutlined />} loading={busy === 'cover'}>{coverUrl ? 'Đổi ảnh bìa' : 'Tải ảnh bìa'}</Button>
        </Upload>
        <span className="media-panel__hint">Ảnh ngang, tỉ lệ khoảng 10:3 (ví dụ 1600×480), tối đa {MAX_MB} MB.</span>
      </div>

      <h2 className="panel__title media-panel__section">
        Album ảnh <span className="media-panel__count">{photos.length}/{MAX_PHOTOS}</span>
      </h2>
      <p className="media-panel__hint">Văn phòng, buổi đào tạo, hoạt động của thực tập sinh: giúp sinh viên hình dung nơi mình sẽ làm.</p>

      {photos.length > 0 && (
        <Image.PreviewGroup>
          <ul className="media-panel__grid">
            {photos.map((photo) => (
              <li key={photo.id}>
                <Image src={photo.url} alt={photo.caption || 'Ảnh album'} />
                <div className="media-panel__item-foot">
                  <span>{photo.caption || 'Không có chú thích'}</span>
                  <Popconfirm title="Xoá ảnh này?" okText="Xoá" cancelText="Huỷ" onConfirm={() => removePhoto(photo)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} loading={busy === photo.id} aria-label="Xoá ảnh" />
                  </Popconfirm>
                </div>
              </li>
            ))}
          </ul>
        </Image.PreviewGroup>
      )}

      {full ? (
        <p className="media-panel__hint">Album đã đủ {MAX_PHOTOS} ảnh. Xoá bớt ảnh cũ để thêm ảnh mới.</p>
      ) : (
        <div className="media-panel__row media-panel__add">
          <Input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={150}
            placeholder="Chú thích (không bắt buộc), ví dụ: Buổi đào tạo thực tập sinh"
          />
          <Upload accept=".jpg,.jpeg,.png,.webp" showUploadList={false} beforeUpload={checkImage} customRequest={uploadPhoto}>
            <Button type="primary" icon={<PlusOutlined />} loading={busy === 'photo'}>Thêm ảnh</Button>
          </Upload>
        </div>
      )}
    </section>
  );
}
