-- Vai trò giảng viên hướng dẫn và phân công cho kỳ thực tập.
-- Chạy lại nhiều lần vẫn an toàn; kỳ thực tập cũ để trống giảng viên.
SET @db := DATABASE();

SET @sql := IF((SELECT COLUMN_TYPE LIKE '%''lecturer''%' FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role') = 0,
  'ALTER TABLE users MODIFY COLUMN role ENUM(''candidate'',''company'',''admin'',''lecturer'') NOT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS lecturers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL UNIQUE,
  full_name   VARCHAR(150) NOT NULL,
  department  VARCHAR(150) NULL,                 -- bộ môn
  phone       VARCHAR(20) NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'internships' AND COLUMN_NAME = 'lecturer_id') = 0,
  'ALTER TABLE internships ADD COLUMN lecturer_id INT UNSIGNED NULL AFTER application_id, ADD INDEX idx_internship_lecturer (lecturer_id), ADD CONSTRAINT fk_internship_lecturer FOREIGN KEY (lecturer_id) REFERENCES lecturers(id) ON DELETE SET NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
