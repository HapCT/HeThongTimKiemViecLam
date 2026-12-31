# Find Jobs: hệ thống hỗ trợ tìm kiếm việc làm và thực tập cho sinh viên

Đồ án 4, Trường Đại học Sư phạm Kỹ thuật Hưng Yên (UTEHY).
Sinh viên thực hiện: Phạm Huy Anh, mã sinh viên 12523003, lớp 12523W.4.
Giảng viên hướng dẫn: ThS. Nguyễn Hoàng Điệp.

Hệ thống kết nối sinh viên đang tìm chỗ thực tập với doanh nghiệp. Doanh nghiệp đăng tin, Khoa duyệt tin, sinh viên tìm việc, tạo CV, nộp đơn và trao đổi với doanh nghiệp ngay trên web.

## Thành phần

| Thư mục | Nội dung | Công nghệ |
|---|---|---|
| `backend/` | REST API và Socket.IO | Node.js, Express 5, MySQL 8, JWT, Zod, Multer, Socket.IO 4.8, Gemini API |
| `web/` | Web cho sinh viên, doanh nghiệp, giảng viên, admin | React 19, Vite, Ant Design 6, Recharts |
| `mobile/` | App cho sinh viên | React Native, Expo SDK 57, Expo Router |
| `job_system.sql` | Cấu trúc CSDL (22 bảng) | MySQL |

## Chức năng chính

**Sinh viên:** tìm việc theo từ khoá, ngành, địa điểm, loại hình, mức lương, sắp xếp theo tin mới hoặc sắp hết hạn; tạo CV trên web hoặc tải CV PDF/DOCX; nộp đơn và theo dõi từng bước của hồ sơ; lưu tin; xác nhận hoặc từ chối lịch phỏng vấn; đánh giá doanh nghiệp; hỏi chatbot tìm việc, hoặc nhờ chatbot đọc CV mặc định để nhận xét và gợi ý tin hợp; bấm "Quan tâm" công ty để nhận tin mới của họ; nhận lời mời ứng tuyển từ doanh nghiệp rồi nộp đơn hoặc từ chối; tắt "Cho doanh nghiệp tìm thấy tôi" nếu không muốn hiện trong tìm kiếm. Khi trúng tuyển tin thực tập: nhận nơi thực tập, viết nhật ký mỗi tuần, nộp báo cáo, xem điểm khi kết thúc.

**Doanh nghiệp:** đăng và sửa tin (sửa tin đã duyệt thì tin quay về chờ duyệt); xem hồ sơ ứng tuyển, đổi trạng thái theo đúng thứ tự (nộp → xem → phỏng vấn → kết quả); hẹn phỏng vấn; tìm ứng viên (lọc riêng sinh viên đang quan tâm công ty) và mời họ ứng tuyển vào một tin, tối đa 30 lời mời mỗi ngày; sửa hồ sơ, tải logo, ảnh bìa và album tối đa 8 ảnh; đọc nhật ký, nhận xét và đánh giá thực tập sinh; xuất Excel; xem thống kê.

**Giảng viên hướng dẫn:** xem các sinh viên được Khoa phân; đọc và nhận xét nhật ký, tải báo cáo, chấm điểm. Tài khoản do Khoa tạo.

**Admin (Khoa):** duyệt hoặc từ chối tin kèm lý do; quản lý tài khoản, ngành nghề; tạo tài khoản giảng viên và phân giảng viên cho nhiều sinh viên một lần; theo dõi mọi kỳ thực tập, chấm điểm hoặc dừng kỳ; xem thống kê toàn hệ thống; xuất Excel.

Các tính năng của bản nâng cấp v2:

- **AI chấm độ phù hợp CV và tin** (Gemini): điểm 0–100, kỹ năng đáp ứng, kỹ năng còn thiếu, gợi ý sửa CV. Sinh viên tự kiểm tra trước khi nộp. Doanh nghiệp thấy điểm trong bảng hồ sơ; điểm được chấm tự động sau khi sinh viên nộp đơn. Kết quả được lưu lại, nội dung CV và tin không đổi thì không gọi Gemini lần nữa.
- **Nhắn tin thời gian thực** giữa sinh viên và doanh nghiệp, mỗi đơn ứng tuyển một cuộc trò chuyện. Có trạng thái đã xem và số tin chưa đọc. Chuông thông báo cũng cập nhật ngay, không phải tải lại trang.
- **Thống kê theo tuần** (4, 8 hoặc 12 tuần): hồ sơ theo tuần, phễu tuyển dụng, tỉ lệ nộp từng tin; tài khoản mới, tin mới, ngành nhiều tin, tỉ lệ duyệt.
- **Cảnh báo việc mới:** sinh viên lưu bộ lọc ở trang Việc làm. Khi Khoa duyệt một tin khớp, sinh viên nhận thông báo và email. Trang chủ có mục "Gợi ý cho bạn" theo cảnh báo, ngành học và tỉnh.
- **Giao diện mới:** lấy hạn nộp làm điểm nhấn (tin còn dưới 7 ngày tô vàng). Hướng dẫn thiết kế ở [web/DESIGN.md](web/DESIGN.md).

## Cài đặt

Cần Node.js 20 trở lên và MySQL 8.

### 1. Tạo CSDL

```sql
CREATE DATABASE job_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE job_system;
SOURCE D:/HeThongTimViecThucTap/job_system.sql;
```

Nếu đã có CSDL từ bản trước (nhánh `main`), không cần tạo lại. Chạy migration để thêm các bảng mới mà không mất dữ liệu:

```powershell
cd backend
npm run migrate
```

Các file trong `backend/migrations/` chỉ thêm bảng, cột còn thiếu, chạy lại nhiều lần vẫn an toàn.

### 2. Biến môi trường

```powershell
cd backend
Copy-Item .env.example .env
```

Mở `backend/.env` và điền các giá trị. Ý nghĩa từng biến có ghi chú ngay trong file. Các biến bắt buộc là `DB_*`, `JWT_SECRET` và `SEED_PASSWORD`. Bỏ trống `GEMINI_API_KEY` thì chatbot và AI chấm CV báo chưa cấu hình, các phần khác vẫn chạy. Bỏ trống `SMTP_USER`/`SMTP_PASS` thì email chỉ được ghi ra log.

### 3. Cài thư viện và dữ liệu mẫu

```powershell
cd backend
npm install
npm run seed -- --yes
```

Seed chép ảnh mẫu của 5 công ty (logo, ảnh bìa, 3 ảnh album) từ `backend/seed-assets/companies/` vào `backend/uploads/images/`. Ảnh mẫu do `backend/scripts/draw_seed_images.py` vẽ bằng Pillow, không dùng logo hay ảnh thật của công ty nào. Ảnh tên `seed_*` không bao giờ bị xoá khi doanh nghiệp đổi ảnh, vì CSDL dev và CSDL test dùng chung.

Lệnh seed xoá sạch dữ liệu trong `DB_NAME` rồi tạo lại dữ liệu mẫu, nên phải có cờ `--yes`. Ngày tháng (hạn nộp, ngày nộp đơn, lịch phỏng vấn) tính theo ngày chạy seed, nên lâu ngày tin mẫu sẽ hết hạn. Trước buổi demo chạy `npm run refresh-demo` (xem trước) rồi `npm run refresh-demo -- --yes` để dời ngày tin, đơn và lịch phỏng vấn mẫu tới hôm nay; tin đã nhập, ảnh và tài khoản giữ nguyên.

### Nhập tin tuyển dụng thật (tuỳ chọn)

```powershell
cd backend
npm run import-jobs
npm run import-jobs -- --yes
```

Lệnh đầu chỉ xem trước, lệnh sau mới ghi. Tin lấy từ API tuyển dụng công khai của 10 công ty (SmartRecruiters, Greenhouse), chỉ lấy tin ở Việt Nam, ưu tiên thực tập và fresher, tối đa 50 tin mỗi công ty (đổi bằng `--limit=20`, chọn một công ty bằng `--company=bosch`). Chạy lại thì cập nhật chứ không tạo trùng; tin đã gỡ ở nguồn thì chuyển sang đã đóng; tin doanh nghiệp tự sửa hoặc tự đóng thì giữ nguyên.

Mỗi công ty có một tài khoản mô phỏng `tuyendung@<tên>.example`, mật khẩu là `SEED_PASSWORD`. Các tài khoản này không do công ty thật quản lý và trang tin có ghi rõ. Email, số điện thoại trong nội dung tin bị ẩn. Logo thật của công ty chỉ tải về máy, không nằm trong git; trước khi đưa web lên mạng công khai cần xin phép hoặc gỡ phần dữ liệu này.

Chạy `npm run seed` sẽ xoá cả dữ liệu nhập, khi đó chạy lại `import-jobs` rồi `company-images`.

### Ảnh thật của công ty (tuỳ chọn)

```powershell
cd backend
npm run company-images
npm run company-images -- --yes
```

Gắn logo, ảnh bìa và album thật (file `real_*` trong `backend/uploads/images/`) vào hồ sơ 15 công ty. Nguồn từng ảnh ghi trong `backend/data/company_images.json`, đều lấy từ trang chính thức của công ty. File ảnh không nằm trong git vì bản quyền thuộc các công ty: máy mới không có các file này thì lệnh bỏ qua và giữ ảnh mẫu. Ảnh doanh nghiệp tự tải lên không bị thay, trừ khi thêm `--all`: dùng sau buổi demo có đổi ảnh để trả về ảnh thật. Trước khi đưa web lên mạng công khai cần xin phép hoặc gỡ các ảnh này.

### 4. Chạy

Cách nhanh: chạy `start.bat` ở thư mục gốc. Script bật backend (cổng 5000), web (cổng 3000) rồi mở trình duyệt.

Chạy từng phần:

```powershell
cd backend
npm start
```

```powershell
cd web
npm install
npm run dev
```

```powershell
cd mobile
npm install
npx expo start
```

Web chạy ở http://localhost:3000. Vite chuyển `/api`, `/uploads` và `/socket.io` sang backend.

## Kiểm thử

```powershell
cd backend
npm test
```

Lệnh này tạo một CSDL riêng `job_system_test` từ `job_system.sql`, seed dữ liệu, bật server ở cổng 5005, chạy 187 test rồi tắt server. CSDL dev không bị đụng tới: số dòng các bảng được đếm trước và sau khi chạy. Test không gọi Gemini thật (dùng Gemini giả) nên không tốn lượt.

Web: `npm run lint` và `npm run build` trong `web/`. Mobile: `npx tsc --noEmit` trong `mobile/`.

## Tài khoản mẫu

Mật khẩu của mọi tài khoản là giá trị `SEED_PASSWORD` trong `.env`.

| Vai trò | Email | Ghi chú |
|---|---|---|
| Admin | `admin@utehy.edu.vn` | Khoa Công nghệ Thông tin |
| Giảng viên | `giangvien1@utehy.edu.vn` | Tên hư cấu; đang hướng dẫn Phạm Huy Anh |
| Giảng viên | `giangvien2@utehy.edu.vn` | Tên hư cấu; đã chấm kỳ của Lê Quang Minh |
| Doanh nghiệp | `hr@fpt.com` | FPT Software |
| Doanh nghiệp | `hr@viettel.com.vn` | Viettel Digital |
| Doanh nghiệp | `tuyendung@vng.com.vn` | VNG |
| Doanh nghiệp | `careers@momo.vn` | MoMo |
| Doanh nghiệp | `career@rikkeisoft.com` | Rikkeisoft |
| Doanh nghiệp mô phỏng | `tuyendung@bosch.example` | Có sau khi chạy `import-jobs`; còn `eurofins`, `sgs`, `accor`, `grab`, `endava`, `nielseniq`, `ubisoft`, `axon`, `binance` |
| Sinh viên | `phamhuyanh44@gmail.com` | Công nghệ thông tin; đang thực tập ở Rikkeisoft, tuần 3 |
| Sinh viên | `nguyenvanan@utehy.edu.vn` | Kỹ thuật phần mềm |
| Sinh viên | `tranthimai@utehy.edu.vn` | Kinh tế số |
| Sinh viên | `lequangminh@utehy.edu.vn` | An toàn thông tin; đã thực tập xong ở FPT, có điểm |
| Sinh viên | `hoangthao@utehy.edu.vn` | Thiết kế đồ hoạ, UI/UX |

Muốn thử nhắn tin giữa hai người trên cùng một máy thì mở một tài khoản ở `http://localhost:3000` và tài khoản kia ở `http://127.0.0.1:3000`. Hai địa chỉ này giữ đăng nhập riêng.

## Giới hạn hiện tại

- App mobile chưa có nhắn tin, AI chấm CV, thống kê, cảnh báo việc mới và theo dõi thực tập. Các tính năng này hiện chỉ có trên web.
- Lượt xem tin chỉ có tổng cộng dồn, chưa có lượt xem theo ngày.
- Khi deploy, backend cần chạy ở nơi giữ được kết nối liên tục cho Socket.IO (ví dụ một máy chủ Node chạy thường trực). Vercel Function không giữ được kết nối này.

## Trước khi đưa lên môi trường thật

1. Đổi mật khẩu MySQL root và `JWT_SECRET`.
2. Đăng nhập `admin@utehy.edu.vn` và đổi mật khẩu ngay sau lần seed đầu tiên.
3. Tạo key Gemini mới, không dùng key đã từng dán vào chat hay commit.
