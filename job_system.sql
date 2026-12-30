-- =====================================================
-- Hệ thống tìm kiếm việc làm và thực tập cho sinh viên
-- MySQL 8.0+ | InnoDB | utf8mb4
-- =====================================================
CREATE DATABASE IF NOT EXISTS job_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE job_system;

-- ---------- 1. TÀI KHOẢN ----------
-- firebase_uid: liên kết với Firebase Auth (đăng nhập web + mobile dùng chung)
CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  firebase_uid  VARCHAR(128) NOT NULL UNIQUE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password      VARCHAR(255) NULL,
  role          ENUM('candidate','company','admin','lecturer') NOT NULL,
  status        ENUM('active','locked','pending') NOT NULL DEFAULT 'active',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_role_status (role, status)
) ENGINE=InnoDB;

-- ---------- 2. HỒ SƠ ỨNG VIÊN ----------
CREATE TABLE candidates (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL UNIQUE,
  full_name   VARCHAR(150) NOT NULL,
  phone       VARCHAR(20),
  birth_date  DATE,
  gender      ENUM('male','female','other'),
  address     VARCHAR(255),
  university  VARCHAR(200),
  major       VARCHAR(200),
  graduation_year YEAR,
  gpa         DECIMAL(3,2),
  bio         TEXT,
  avatar_url  VARCHAR(500),
  is_discoverable TINYINT(1) NOT NULL DEFAULT 1,   -- tắt: không hiện trong Tìm ứng viên, không nhận lời mời
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 3. DOANH NGHIỆP ----------
CREATE TABLE companies (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL UNIQUE,
  name        VARCHAR(255) NOT NULL,
  tax_code    VARCHAR(20),
  industry    VARCHAR(150),
  size        VARCHAR(50),
  address     VARCHAR(255),
  website     VARCHAR(255),
  phone       VARCHAR(20),
  description TEXT,
  logo_url    VARCHAR(500),
  cover_url   VARCHAR(500),                    -- ảnh bìa trang công ty
  is_partner  TINYINT(1) NOT NULL DEFAULT 0,    -- admin đánh dấu đối tác của khoa
  partner_since YEAR,
  partner_note  VARCHAR(500),
  source_url    VARCHAR(500) NULL,              -- trang tuyển dụng gốc, chỉ có ở công ty mô phỏng
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_company_name (name)
) ENGINE=InnoDB;

-- ---------- 4. DANH MỤC ----------
CREATE TABLE categories (            -- ngành nghề
  id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(150) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- ---------- 5. CV ----------
-- type = 'created': tạo trên hệ thống (nội dung lưu JSON)
-- type = 'uploaded': tải file lên Firebase Storage (lưu file_url)
CREATE TABLE cvs (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  candidate_id  INT UNSIGNED NOT NULL,
  title         VARCHAR(200) NOT NULL,
  type          ENUM('created','uploaded') NOT NULL,
  content       JSON NULL,
  file_url      VARCHAR(500) NULL,
  is_default    TINYINT(1) NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 6. TIN TUYỂN DỤNG ----------
CREATE TABLE jobs (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id    INT UNSIGNED NOT NULL,
  category_id   INT UNSIGNED,
  title         VARCHAR(255) NOT NULL,
  description   TEXT NOT NULL,
  requirements  TEXT,
  benefits      TEXT,
  duration_months   TINYINT UNSIGNED NULL,      -- 4 cột dưới đây chỉ dùng cho tin thực tập
  start_date        DATE NULL,
  sessions_per_week TINYINT UNSIGNED NULL,      -- số buổi mỗi tuần
  supports_report   TINYINT(1) NULL,            -- hỗ trợ dấu và số liệu làm báo cáo
  skills            JSON NULL,                  -- mảng tên kỹ năng, tối đa 8
  source_url    VARCHAR(500) NULL,              -- tin gốc, chỉ có ở tin nhập từ API công khai
  job_type      ENUM('full_time','part_time','internship') NOT NULL,
  location      VARCHAR(150) NOT NULL,          -- tỉnh/thành, dùng để lọc
  salary_min    INT UNSIGNED,
  salary_max    INT UNSIGNED,
  salary_negotiable TINYINT(1) NOT NULL DEFAULT 0,
  quantity      SMALLINT UNSIGNED DEFAULT 1,
  deadline      DATE,
  status        ENUM('pending','approved','rejected','closed') NOT NULL DEFAULT 'pending',
  reject_reason VARCHAR(500),
  reviewed_by   INT UNSIGNED NULL,              -- admin duyệt
  reviewed_at   DATETIME NULL,
  view_count    INT UNSIGNED NOT NULL DEFAULT 0,
  is_deleted    TINYINT(1) NOT NULL DEFAULT 0,  -- xoá mềm
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)  ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by) REFERENCES users(id)      ON DELETE SET NULL,
  INDEX idx_search (status, job_type, location, category_id),
  INDEX idx_salary (salary_min, salary_max),
  UNIQUE KEY uq_job_source (source_url),
  FULLTEXT KEY ft_job (title, description)      -- tìm theo từ khoá
) ENGINE=InnoDB;

-- ---------- 7. VIỆC LÀM YÊU THÍCH ----------
CREATE TABLE saved_jobs (
  candidate_id INT UNSIGNED NOT NULL,
  job_id       INT UNSIGNED NOT NULL,
  saved_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (candidate_id, job_id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (job_id)       REFERENCES jobs(id)       ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 8. ĐƠN ỨNG TUYỂN ----------
CREATE TABLE applications (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_id        INT UNSIGNED NOT NULL,
  candidate_id  INT UNSIGNED NOT NULL,
  cv_id         INT UNSIGNED NOT NULL,
  cover_letter  TEXT,
  status        ENUM('submitted','viewed','interview','accepted','rejected')
                NOT NULL DEFAULT 'submitted',
  note          VARCHAR(500),                   -- ghi chú của doanh nghiệp
  applied_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_apply (job_id, candidate_id),   -- mỗi người ứng tuyển 1 lần/tin
  FOREIGN KEY (job_id)       REFERENCES jobs(id)       ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (cv_id)        REFERENCES cvs(id),
  INDEX idx_cand_status (candidate_id, status)
) ENGINE=InnoDB;

-- ---------- 9. LỊCH PHỎNG VẤN ----------
CREATE TABLE interviews (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL,
  scheduled_at   DATETIME NOT NULL,
  format         ENUM('online','offline') NOT NULL DEFAULT 'online',
  location       VARCHAR(255),                  -- địa chỉ hoặc link họp
  note           VARCHAR(500),
  status         ENUM('scheduled','confirmed','declined','cancelled','done')
                 NOT NULL DEFAULT 'scheduled',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  INDEX idx_sched (scheduled_at)
) ENGINE=InnoDB;

-- ---------- 10. THÔNG BÁO ----------
-- Lưu lịch sử thông báo trong MySQL
CREATE TABLE notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,            -- người nhận
  sender_id   INT UNSIGNED NULL,                -- người gửi (DN / hệ thống)
  title       VARCHAR(255) NOT NULL,
  body        TEXT,
  type        ENUM('application','interview','system','job','invitation','internship') NOT NULL DEFAULT 'system',
  ref_id      INT UNSIGNED NULL,                -- id đơn ứng tuyển / lịch PV / tin
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)   REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_user_read (user_id, is_read, created_at)
) ENGINE=InnoDB;

-- ---------- 11. ĐÁNH GIÁ DOANH NGHIỆP ----------
CREATE TABLE company_reviews (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id   INT UNSIGNED NOT NULL,
  candidate_id INT UNSIGNED NOT NULL,
  rating       TINYINT UNSIGNED NOT NULL DEFAULT 5,
  comment      TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  UNIQUE KEY unique_company_candidate (company_id, candidate_id),
  INDEX idx_comp_review (company_id)
) ENGINE=InnoDB;

-- ---------- 12. AI CHẤM ĐỘ PHÙ HỢP CV - TIN (bộ nhớ đệm) ----------
CREATE TABLE cv_job_matches (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cv_id           INT UNSIGNED NOT NULL,
  job_id          INT UNSIGNED NOT NULL,
  score           TINYINT UNSIGNED NOT NULL,          -- 0..100
  summary         VARCHAR(600) NOT NULL,
  matched_skills  JSON NOT NULL,
  missing_skills  JSON NOT NULL,
  suggestions     JSON NOT NULL,
  input_hash      CHAR(64) NOT NULL,                  -- băm nội dung CV + tin: đổi thì chấm lại
  model           VARCHAR(80) NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (cv_id)  REFERENCES cvs(id)  ON DELETE CASCADE,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  UNIQUE KEY uq_cv_job (cv_id, job_id)
) ENGINE=InnoDB;

-- ---------- 13. NHẮN TIN (một cuộc trò chuyện cho mỗi đơn ứng tuyển) ----------
CREATE TABLE conversations (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id     INT UNSIGNED NOT NULL UNIQUE,
  candidate_user_id  INT UNSIGNED NOT NULL,
  company_user_id    INT UNSIGNED NOT NULL,
  last_message_at    DATETIME NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (application_id)    REFERENCES applications(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (company_user_id)   REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_conv_candidate (candidate_user_id, last_message_at),
  INDEX idx_conv_company (company_user_id, last_message_at)
) ENGINE=InnoDB;

CREATE TABLE messages (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id  INT UNSIGNED NOT NULL,
  sender_id        INT UNSIGNED NOT NULL,
  body             TEXT NOT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at          DATETIME NULL,                    -- người nhận đã đọc
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id)       REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_msg_conv (conversation_id, id),
  INDEX idx_msg_unread (conversation_id, read_at)
) ENGINE=InnoDB;

-- ---------- 14. CẢNH BÁO VIỆC MỚI ----------
CREATE TABLE job_alerts (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  candidate_id  INT UNSIGNED NOT NULL,
  keyword       VARCHAR(100) NULL,
  location      VARCHAR(100) NULL,
  job_type      ENUM('full_time','part_time','internship') NULL,
  category_id   INT UNSIGNED NULL,
  min_salary    INT UNSIGNED NULL,
  max_salary    INT UNSIGNED NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id)  REFERENCES categories(id) ON DELETE SET NULL,
  INDEX idx_alert_active (is_active)
) ENGINE=InnoDB;

-- Mỗi sinh viên chỉ được báo một lần cho mỗi tin (dù nhiều cảnh báo cùng khớp, hay tin được duyệt lại)
CREATE TABLE job_alert_hits (
  candidate_id  INT UNSIGNED NOT NULL,
  job_id        INT UNSIGNED NOT NULL,
  alert_id      INT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (candidate_id, job_id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (job_id)       REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (alert_id)     REFERENCES job_alerts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 15. KẾT NỐI HAI CHIỀU ----------
CREATE TABLE company_follows (
  candidate_id  INT UNSIGNED NOT NULL,
  company_id    INT UNSIGNED NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (candidate_id, company_id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (company_id)   REFERENCES companies(id) ON DELETE CASCADE,
  INDEX idx_follow_company (company_id)
) ENGINE=InnoDB;

CREATE TABLE job_invitations (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_id        INT UNSIGNED NOT NULL,
  company_id    INT UNSIGNED NOT NULL,
  candidate_id  INT UNSIGNED NOT NULL,
  message       VARCHAR(500) NULL,
  status        ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at  DATETIME NULL,
  UNIQUE KEY uq_invite_job_candidate (job_id, candidate_id),
  FOREIGN KEY (job_id)       REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (company_id)   REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  INDEX idx_invite_candidate (candidate_id, status),
  INDEX idx_invite_company_day (company_id, created_at)
) ENGINE=InnoDB;

-- ---------- 16. ẢNH CÔNG TY ----------
CREATE TABLE company_photos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id  INT UNSIGNED NOT NULL,
  url         VARCHAR(500) NOT NULL,
  caption     VARCHAR(150) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  INDEX idx_photo_company (company_id, id)
) ENGINE=InnoDB;

-- ---------- 17. GIẢNG VIÊN HƯỚNG DẪN ----------
CREATE TABLE lecturers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL UNIQUE,
  full_name   VARCHAR(150) NOT NULL,
  department  VARCHAR(150) NULL,                 -- bộ môn
  phone       VARCHAR(20) NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 18. KỲ THỰC TẬP ----------
-- Tạo khi đơn vào tin thực tập chuyển sang trúng tuyển, chờ sinh viên xác nhận
CREATE TABLE internships (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL UNIQUE,      -- một đơn trúng tuyển có tối đa một kỳ
  lecturer_id    INT UNSIGNED NULL,                 -- giảng viên hướng dẫn do Khoa phân
  status         ENUM('pending','active','completed','declined','stopped') NOT NULL DEFAULT 'pending',
  start_date     DATE NULL,
  end_date       DATE NULL,
  stop_reason    VARCHAR(500) NULL,
  report_url     VARCHAR(500) NULL,
  report_name    VARCHAR(255) NULL,
  report_submitted_at  DATETIME NULL,
  company_score        DECIMAL(3,1) NULL,
  company_comment      VARCHAR(2000) NULL,
  company_evaluated_at DATETIME NULL,
  faculty_score        DECIMAL(3,1) NULL,
  faculty_comment      VARCHAR(2000) NULL,
  graded_at      DATETIME NULL,
  graded_by      INT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  FOREIGN KEY (graded_by)      REFERENCES users(id)        ON DELETE SET NULL,
  INDEX idx_internship_status (status),
  INDEX idx_internship_lecturer (lecturer_id),
  CONSTRAINT fk_internship_lecturer FOREIGN KEY (lecturer_id) REFERENCES lecturers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 19. NHẬT KÝ THỰC TẬP ----------
CREATE TABLE internship_logs (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  internship_id    INT UNSIGNED NOT NULL,
  week_no          TINYINT UNSIGNED NOT NULL,       -- tuần 1 bắt đầu từ start_date
  content          TEXT NOT NULL,
  company_feedback VARCHAR(1000) NULL,
  faculty_feedback VARCHAR(1000) NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_internship_week (internship_id, week_no),
  FOREIGN KEY (internship_id) REFERENCES internships(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- DỮ LIỆU MẪU ----------
INSERT INTO categories (name) VALUES
 ('Công nghệ thông tin'),('Kinh tế - Tài chính'),('Marketing'),
 ('Thiết kế'),('Giáo dục'),('Kỹ thuật');