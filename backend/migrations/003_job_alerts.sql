-- Giai đoạn 5: cảnh báo việc mới. Sinh viên lưu bộ lọc; khi admin duyệt một tin khớp thì nhận thông báo.
CREATE TABLE IF NOT EXISTS job_alerts (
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
CREATE TABLE IF NOT EXISTS job_alert_hits (
  candidate_id  INT UNSIGNED NOT NULL,
  job_id        INT UNSIGNED NOT NULL,
  alert_id      INT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (candidate_id, job_id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  FOREIGN KEY (job_id)       REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (alert_id)     REFERENCES job_alerts(id) ON DELETE SET NULL
) ENGINE=InnoDB;
