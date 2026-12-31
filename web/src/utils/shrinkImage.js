// Thu nhỏ ảnh trước khi tải lên: cạnh dài tối đa maxSize, xuất WebP (giữ nền trong suốt của logo).
// Ảnh đã nhỏ, hoặc trình duyệt không xử lý được, thì gửi nguyên tệp gốc.
export async function shrinkImage(file, maxSize) {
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
