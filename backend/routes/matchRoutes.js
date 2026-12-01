const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const matchController = require('../controllers/matchController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, matchSchemas } = require('../middlewares/validate');

// Mỗi lần chấm có thể tốn một lượt Gemini; giới hạn theo tài khoản (đã đăng nhập)
const matchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn đã đánh giá CV quá nhiều lần. Thử lại sau 15 phút.' }
});

router.post('/check', authenticate, authorize('candidate'), matchLimiter, validate(matchSchemas.check), matchController.checkMatch);
router.get('/application/:applicationId', authenticate, authorize('company', 'admin'), matchController.getApplicationMatch);
router.post('/application/:applicationId', authenticate, authorize('company', 'admin'), matchLimiter, matchController.scoreApplication);

module.exports = router;
