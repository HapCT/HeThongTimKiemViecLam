-- Nguồn của tin và công ty nhập từ API tuyển dụng công khai (npm run import-jobs).
-- Chạy lại nhiều lần vẫn an toàn; dữ liệu cũ để trống.
SET @db := DATABASE();

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'jobs' AND COLUMN_NAME = 'source_url') = 0,
  'ALTER TABLE jobs ADD COLUMN source_url VARCHAR(500) NULL AFTER skills, ADD UNIQUE KEY uq_job_source (source_url)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'source_url') = 0,
  'ALTER TABLE companies ADD COLUMN source_url VARCHAR(500) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
