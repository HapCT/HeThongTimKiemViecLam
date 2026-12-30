# Giao diện Find Jobs

Hướng thiết kế: **bảng tin thực tập của khoa**. Hạn nộp là điểm nhấn duy nhất (ô lịch `DeadlineStamp`, ≤ 7 ngày tô vàng dạ quang). Mọi thứ khác yên tĩnh, rõ ràng, sáng.
Trang mẫu đã làm theo hướng này: `src/pages/HomePage.jsx` + `HomePage.css`, `src/components/JobCard.jsx` + `JobCard.css`. Đọc hai trang này trước khi làm trang khác.

## Màu (chỉ dùng biến CSS, không viết mã hex trong JSX)
| Biến | Dùng cho |
|---|---|
| `--paper` `#F6F7F4` | nền trang |
| `--surface` `#FFFFFF` | thẻ, khối, ô nhập |
| `--ink` / `--ink-2` / `--ink-3` | chữ chính / phụ / chú thích |
| `--line` / `--line-soft` | viền / viền nhạt, nền nhãn |
| `--pine` / `--pine-dark` / `--pine-tint` | màu chính: nút, link, mục đang chọn |
| `--marker` / `--marker-tint` | **chỉ** cho hạn nộp sắp đến. Không dùng làm màu trang trí |
| `--brick` / `--brick-tint` | lỗi, từ chối, hết hạn, xoá |

Nút chính: `type="primary"` của antd (đã nhận màu `--pine` qua theme). Nút xoá: `danger`.
Không gradient, không bóng đổ đậm, không nền màu cả khối lớn.

## Chữ
- Tiêu đề: class `display` (Bricolage Grotesque). Nội dung: Be Vietnam Pro (mặc định).
- Viết hoa kiểu câu. **Không** viết HOA TOÀN BỘ cho nhãn/tag, **không** thêm "→" vào nút/link, không nhãn nhỏ viết hoa phía trên tiêu đề.
- Nút ghi đúng hành động: "Lưu thay đổi", "Đăng tin", "Huỷ lịch" (không "Submit", "Xác nhận" chung chung).
- Lỗi nói rõ chuyện gì và cách sửa, không xin lỗi. Trang trống nói việc nên làm tiếp.

## Bo góc
`--r-card` 12px (khối, thẻ) > `--r-control` 8px (ô nhập, nút) > `--r-tag` 6px (nhãn). Không dùng bo góc tròn hẳn trừ avatar.

## Thành phần dùng chung (`src/components/ui/`)
- `PageHeader` — `title`, `description`, `actions`. Mọi trang dùng cái này thay cho Title + Text tự viết.
- `StatusTag` — `kind` (`application` | `interview` | `job` | `user`) + `status`. Thay mọi `statusConfig` / `<Tag color=...>` trạng thái tự viết. Chữ của nhãn lấy từ `utils/statusLabels.js` (`statusText(kind, status)` cho Excel, Select...).
- `StatCard` — `label`, `value`, `hint`, `loading`, `onClick`. Đặt trong `<div className="stat-grid">`.
- `EmptyState` — `title`, `description`, `action`.
- `DeadlineStamp` — `deadline`, `size` (`md` | `sm`). `CompanyMark` — `name`, `logoUrl`, `size` (logo, lỗi thì hiện chữ viết tắt).
- Class CSS: `.page` (khung trang thường, có lề trên/dưới), `.panel` + `.panel__title` (khối có viền thay cho `Card` mặc định), `.app-container`.
- Định dạng: `utils/jobFormat.js` (`formatSalary`, `JOB_TYPE_LABELS`), `utils/jobDeadline.js`.

## Linh vật cú (`src/components/mascot/`)
- `Mascot` đứng góc dưới phải, thay nút mở trợ lý (nằm trong `ChatbotWidget`). `OwlSvg` là hình vẽ, dùng lại được ở cỡ nhỏ (đầu khung chat).
- Màu riêng của cú: thân `--pine`, mặt và mí mắt `#2B8570`, mỏ/chân/tua mũ vàng đất `#D9A441` (biến `--owl-ochre` trong `Mascot.css`). **Không** dùng `--marker` cho cú vì màu đó chỉ báo hạn nộp.
- Trang muốn cú nói một câu thì gọi `mascotSay({ key, text })` (`utils/mascot.js`). Mỗi key chỉ nói một lần mỗi phiên, câu chỉ hiện trên trang đã gọi. Dùng tiết kiệm: chỉ cho điều có ích ngay (sắp hết hạn, gợi ý tính năng), không quảng cáo.
- Chuyển động đặt trong `@media (prefers-reduced-motion: no-preference)`.

## Khung trang
- Trang thường: `<div className="page"><div className="app-container"><PageHeader .../> ...</div></div>`.
- Trang doanh nghiệp, admin đã nằm trong `layouts/DashboardLayout` (menu trái, lề sẵn). Trong các trang này **không** tự thêm nền/padding ngoài cùng, không lặp lại menu.

## CSS
- Mỗi trang một file `TênTrang.css` cạnh file JSX, class đặt tiền tố theo trang (ví dụ `.jobs-page__filters`) để không đè nhau.
- Hạn chế `style={{...}}` inline: chỉ cho chỉnh lẻ một chỗ. Không sửa `index.css` và `components/ui/*` trong trang.

## Điện thoại (375px)
- Không được tràn ngang. Bảng antd: `scroll={{ x: 'max-content' }}`. Lưới nhiều cột xuống một cột dưới 600–768px.
- Nút chính đủ lớn để bấm (cao ≥ 38px).

## Chuyển động
Chỉ chuyển động khi người dùng thao tác (mở, đóng, xác nhận). Không thêm hiệu ứng hiện dần cho từng khối. `prefers-reduced-motion` đã tắt chuyển động toàn cục.
