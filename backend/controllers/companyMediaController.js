// Ảnh bìa và album ảnh của doanh nghiệp; trạng thái đối tác do admin đặt.
const { pool } = require('../config/db');
const { removeImageFile } = require('./candidateController');

const MAX_PHOTOS = 8;

// POST /api/companies/upload-cover (doanh nghiệp)
exports.uploadCover = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Vui lòng chọn ảnh bìa' });
  const fileUrl = `/uploads/images/${req.file.filename}`;
  try {
    const [[row]] = await pool.query('SELECT cover_url FROM companies WHERE id = ?', [req.user.company_id]);
    await pool.query('UPDATE companies SET cover_url = ? WHERE id = ?', [fileUrl, req.user.company_id]);
    if (row?.cover_url !== fileUrl) removeImageFile(row?.cover_url);
    res.json({ success: true, message: 'Đã cập nhật ảnh bìa', data: { url: fileUrl } });
  } catch (error) {
    console.error('uploadCover error:', error);
    removeImageFile(fileUrl);
    res.status(500).json({ success: false, message: 'Lỗi server khi tải ảnh bìa' });
  }
};

// POST /api/companies/photos (doanh nghiệp) — multipart: image, caption
exports.addPhoto = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Vui lòng chọn ảnh' });
  const fileUrl = `/uploads/images/${req.file.filename}`;
  const caption = typeof req.body.caption === 'string' ? req.body.caption.trim() : '';
  const reject = (status, message) => {
    removeImageFile(fileUrl);
    return res.status(status).json({ success: false, message });
  };
  try {
    if (caption.length > 150) return reject(400, 'Chú thích tối đa 150 ký tự');
    const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM company_photos WHERE company_id = ?', [req.user.company_id]);
    if (Number(count.total) >= MAX_PHOTOS) return reject(400, `Album tối đa ${MAX_PHOTOS} ảnh. Xoá bớt ảnh cũ rồi thêm ảnh mới.`);

    const [result] = await pool.query(
      'INSERT INTO company_photos (company_id, url, caption) VALUES (?, ?, ?)',
      [req.user.company_id, fileUrl, caption || null]
    );
    res.status(201).json({
      success: true,
      message: 'Đã thêm ảnh vào album',
      data: { id: result.insertId, url: fileUrl, caption: caption || null }
    });
  } catch (error) {
    console.error('addPhoto error:', error);
    return reject(500, 'Lỗi server khi thêm ảnh');
  }
};

// DELETE /api/companies/photos/:photoId (doanh nghiệp, chỉ ảnh của mình)
exports.deletePhoto = async (req, res) => {
  try {
    const [[photo]] = await pool.query(
      'SELECT id, url FROM company_photos WHERE id = ? AND company_id = ?',
      [req.params.photoId, req.user.company_id]
    );
    if (!photo) return res.status(404).json({ success: false, message: 'Không tìm thấy ảnh' });
    await pool.query('DELETE FROM company_photos WHERE id = ?', [photo.id]);
    removeImageFile(photo.url);
    res.json({ success: true, message: 'Đã xoá ảnh' });
  } catch (error) {
    console.error('deletePhoto error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi xoá ảnh' });
  }
};

// PATCH /api/admin/companies/:id/partner (admin) — { is_partner, partner_since?, partner_note? }
exports.setPartner = async (req, res) => {
  try {
    const { is_partner: isPartner, partner_since: since, partner_note: note } = req.body;
    // Tắt đối tác thì xoá luôn năm ký và ghi chú để không còn hiển thị sót
    const [result] = await pool.query(
      'UPDATE companies SET is_partner = ?, partner_since = ?, partner_note = ? WHERE id = ?',
      [isPartner ? 1 : 0, isPartner ? since ?? null : null, isPartner ? note || null : null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy doanh nghiệp' });
    res.json({
      success: true,
      message: isPartner ? 'Đã đánh dấu là đối tác của khoa' : 'Đã bỏ đánh dấu đối tác',
      data: { is_partner: isPartner ? 1 : 0, partner_since: isPartner ? since ?? null : null, partner_note: isPartner ? note || null : null }
    });
  } catch (error) {
    console.error('setPartner error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật đối tác' });
  }
};

exports.MAX_PHOTOS = MAX_PHOTOS;
