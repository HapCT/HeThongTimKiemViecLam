import { useState } from 'react';
import './ui.css';

// Bỏ các tiền tố pháp lý để lấy chữ cái đại diện: "Công ty Cổ phần FPT (FPT Software)" -> "FPT"
const LEGAL_PREFIX = /^(tổng\s+)?(công\s+ty|cty)(\s+(cổ\s+phần|tnhh|cp))?(\s+(dịch\s+vụ|công\s+nghệ))?\s*/i;

function companyInitials(name = '') {
  const core = name.replace(/\(.*?\)/g, '').replace(LEGAL_PREFIX, '').trim();
  const words = core.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'DN';
  // Tên viết tắt sẵn (FPT, VNG) giữ nguyên
  if (words[0].length <= 4 && words[0] === words[0].toUpperCase()) return words[0];
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// Logo công ty; ảnh lỗi hoặc không có thì hiện chữ viết tắt thay vì ô "Logo" xám
export default function CompanyMark({ name, logoUrl, size = 48 }) {
  // Nhớ link nào đã lỗi để đổi logo mới thì thử hiện lại
  const [failedUrl, setFailedUrl] = useState(null);
  const showImage = logoUrl && failedUrl !== logoUrl;
  return (
    <div className="company-mark" style={{ width: size, height: size }} aria-hidden="true">
      {showImage ? (
        <img src={logoUrl} alt="" onError={() => setFailedUrl(logoUrl)} />
      ) : (
        <span style={{ fontSize: Math.round(size * 0.3) }}>{companyInitials(name)}</span>
      )}
    </div>
  );
}
