const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const conversationController = require('../controllers/conversationController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, conversationSchemas } = require('../middlewares/validate');

// Chống gửi dồn dập: 30 tin mỗi phút cho mỗi tài khoản
const sendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn gửi tin quá nhanh. Đợi một phút rồi gửi tiếp.' }
});

router.use(authenticate, authorize('candidate', 'company'));

router.get('/', conversationController.listConversations);
router.get('/unread-count', conversationController.unreadCount);
router.post('/', validate(conversationSchemas.start), conversationController.startConversation);
router.get('/:id', conversationController.getConversation);
router.get('/:id/messages', conversationController.getMessages);
router.post('/:id/messages', sendLimiter, validate(conversationSchemas.send), conversationController.sendMessage);
router.post('/:id/read', conversationController.markRead);

module.exports = router;
