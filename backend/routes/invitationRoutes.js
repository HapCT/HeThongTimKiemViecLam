const express = require('express');
const router = express.Router();
const invitationController = require('../controllers/invitationController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, invitationSchemas } = require('../middlewares/validate');

router.use(authenticate);
router.get('/', authorize('candidate', 'company'), invitationController.listInvitations);
router.post('/', authorize('company'), validate(invitationSchemas.create), invitationController.createInvitation);
router.patch('/:id', authorize('candidate'), validate(invitationSchemas.respond), invitationController.respondInvitation);

module.exports = router;
