// Màu biểu đồ (SVG không đọc được biến CSS trong thuộc tính fill nên khai báo hex ở đây).
// Đã kiểm bằng validate_palette.js của skill dataviz (nền trắng): đạt độ sáng, độ đậm sắc,
// tách biệt cho người mù màu (ΔE 18.6) và tương phản >= 3:1.
// Vàng (#F2D64B) và đỏ gạch dành riêng cho hạn nộp / lỗi, không dùng làm màu chuỗi.
export const CHART = {
  series1: '#0E8C70', // xanh thông (đậm sắc hơn --pine một chút cho dễ thấy trên biểu đồ)
  series2: '#6A5ACD', // tím
  grid: '#EAEEEA', // = --line-soft
  axis: '#7D8B86', // = --ink-3
  ink: '#1C2B27'
};

// '2026-11-30' -> '30/11'
export const shortDate = (key) => {
  const [, m, d] = key.split('-');
  return `${d}/${m}`;
};
