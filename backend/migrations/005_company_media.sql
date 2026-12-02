-- Ảnh công ty (ảnh bìa, album) và thông tin đối tác do admin quản lý.
-- Chạy lại nhiều lần vẫn an toàn.

-- Thêm cột nếu chưa có (MySQL 8 chưa có ADD COLUMN IF NOT EXISTS)
SET @db := DATABASE();

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'cover_url') = 0,
  'ALTER TABLE companies ADD COLUMN cover_url VARCHAR(500) NULL AFTER logo_url', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'is_partner') = 0,
  'ALTER TABLE companies ADD COLUMN is_partner TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'partner_since') = 0,
  'ALTER TABLE companies ADD COLUMN partner_since YEAR NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'partner_note') = 0,
  'ALTER TABLE companies ADD COLUMN partner_note VARCHAR(500) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Album ảnh của công ty (tối đa 8 ảnh, giới hạn kiểm ở backend)
CREATE TABLE IF NOT EXISTS company_photos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id  INT UNSIGNED NOT NULL,
  url         VARCHAR(500) NOT NULL,
  caption     VARCHAR(150) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  INDEX idx_photo_company (company_id, id)
) ENGINE=InnoDB;
