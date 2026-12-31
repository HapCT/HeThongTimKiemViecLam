const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MB = 1024 * 1024;
const MAX_ORIGINAL_MB = 20; // ảnh gốc người dùng chọn
const MAX_UPLOAD_MB = 2; // ảnh gửi lên, khớp backend/middlewares/upload.js

// Lỗi của tệp vừa chọn, hoặc null nếu dùng được. Ảnh điện thoại vài MB vẫn nhận vì sẽ được thu nhỏ.
export function imageProblem(file) {
  if (!TYPES.includes(file.type)) return 'Ảnh phải là JPG, PNG hoặc WEBP';
  if (file.size > MAX_ORIGINAL_MB * MB) return `Ảnh tối đa ${MAX_ORIGINAL_MB} MB`;
  return null;
}

// Ảnh để gửi lên: thu nhỏ trước rồi mới kiểm dung lượng
export async function shrinkImage(file, maxSize) {
  const image = await toSmallWebp(file, maxSize);
  if (image.size > MAX_UPLOAD_MB * MB) {
    throw new Error(`Không thu nhỏ được ảnh này. Hãy chọn ảnh dưới ${MAX_UPLOAD_MB} MB.`);
  }
  return image;
}

// Cạnh dài tối đa maxSize, xuất WebP (giữ nền trong suốt của logo).
// Ảnh đã nhỏ, hoặc trình duyệt không xử lý được, thì trả nguyên tệp gốc.
async function toSmallWebp(file, maxSize) {
  if (file.size < 150 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
    // Safari cũ không xuất được WebP mà trả PNG
    if (blob?.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}
