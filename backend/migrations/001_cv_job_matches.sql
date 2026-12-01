-- Nâng DB đang có lên giai đoạn 2 (AI chấm độ phù hợp CV - tin) mà không mất dữ liệu.
-- Chạy: mysql -u root -p job_system < backend/migrations/001_cv_job_matches.sql
CREATE TABLE IF NOT EXISTS cv_job_matches (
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
