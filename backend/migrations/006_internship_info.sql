-- Thông tin thực tập (thời lượng, ngày bắt đầu, số buổi, hỗ trợ báo cáo) và nhãn kỹ năng của tin tuyển dụng.
-- Cột nào cũng cho phép trống nên tin cũ giữ nguyên. Chạy lại nhiều lần vẫn an toàn.
SET @db := DATABASE();

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'duration_months') = 0,
  'ALTER TABLE jobs ADD COLUMN duration_months TINYINT UNSIGNED NULL AFTER benefits', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'start_date') = 0,
  'ALTER TABLE jobs ADD COLUMN start_date DATE NULL AFTER duration_months', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'sessions_per_week') = 0,
  'ALTER TABLE jobs ADD COLUMN sessions_per_week TINYINT UNSIGNED NULL AFTER start_date', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'supports_report') = 0,
  'ALTER TABLE jobs ADD COLUMN supports_report TINYINT(1) NULL AFTER sessions_per_week', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'skills') = 0,
  'ALTER TABLE jobs ADD COLUMN skills JSON NULL AFTER supports_report', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
