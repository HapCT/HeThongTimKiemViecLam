const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const chatbotController = require('../controllers/chatbotController');
const { validate, chatbotSchemas } = require('../middlewares/validate');
const { optionalAuth } = require('../middlewares/auth');

// Mỗi tin nhắn tốn một lượt gọi Gemini nên giới hạn chặt hơn các API khác
const chatbotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 20, // Tối đa 20 tin nhắn mỗi IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn đã hỏi quá nhiều, vui lòng thử lại sau 15 phút' }
});

// optionalAuth: biết sinh viên nào đang hỏi để đánh giá hồ sơ; khách vẫn dùng được
router.post('/', optionalAuth, chatbotLimiter, validate(chatbotSchemas.chat), chatbotController.chat);

module.exports = router;
