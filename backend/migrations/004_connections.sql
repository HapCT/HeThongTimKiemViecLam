-- Kết nối hai chiều: sinh viên quan tâm công ty, doanh nghiệp mời sinh viên ứng tuyển.
-- Chạy lại nhiều lần vẫn an toàn.

-- Sinh viên tắt thì không hiện trong "Tìm ứng viên" và không nhận lời mời.
-- MySQL 8 chưa có ADD COLUMN IF NOT EXISTS nên kiểm information_schema trước.
SET @has_col := (SELECT COUNT(*) FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'candidates' AND COLUMN_NAME = 'is_discoverable');
SET @sql := IF(@has_col = 0,
  'ALTER TABLE candidates ADD COLUMN is_discoverable TINYINT(1) NOT NULL DEFAULT 1',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Loại thông báo mới cho lời mời ứng tuyển (MODIFY chạy lại vẫn ra cùng kết quả)
ALTER TABLE notifications
  MODIFY COLUMN type ENUM('application','interview','system','job','invitation') NOT NULL DEFAULT 'system';

CREATE TABLE IF NOT EXISTS company_follows (
  candidate_id  INT UNSIGNED NOT NULL,
  company_id    INT UNSIGNED NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (candidate_id, company_id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (company_id)   REFERENCES companies(id) ON DELETE CASCADE,
  INDEX idx_follow_company (company_id)
) ENGINE=InnoDB;

-- Mỗi (tin, sinh viên) chỉ một lời mời
CREATE TABLE IF NOT EXISTS job_invitations (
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
