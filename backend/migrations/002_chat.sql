-- Giai đoạn 3: nhắn tin giữa sinh viên và doanh nghiệp, một cuộc trò chuyện cho mỗi đơn ứng tuyển.
CREATE TABLE IF NOT EXISTS conversations (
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

CREATE TABLE IF NOT EXISTS messages (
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
