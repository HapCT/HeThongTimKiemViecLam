-- Theo dõi thực tập sau khi trúng tuyển: kỳ thực tập, nhật ký tuần, loại thông báo mới.
-- Chạy lại nhiều lần vẫn an toàn.
SET @db := DATABASE();

CREATE TABLE IF NOT EXISTS internships (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL UNIQUE,      -- một đơn trúng tuyển có tối đa một kỳ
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
  INDEX idx_internship_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS internship_logs (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @sql := IF((SELECT COLUMN_TYPE LIKE '%''internship''%' FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'type') = 0,
  'ALTER TABLE notifications MODIFY COLUMN type ENUM(''application'',''interview'',''system'',''job'',''invitation'',''internship'') NOT NULL DEFAULT ''system''', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Đơn thực tập đã trúng tuyển từ trước: mở kỳ thực tập chờ sinh viên xác nhận
INSERT INTO internships (application_id)
SELECT a.id FROM applications a
JOIN jobs j ON j.id = a.job_id
LEFT JOIN internships i ON i.application_id = a.id
WHERE a.status = 'accepted' AND j.job_type = 'internship' AND i.id IS NULL;
