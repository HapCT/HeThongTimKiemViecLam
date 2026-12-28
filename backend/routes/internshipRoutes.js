const express = require('express');
const router = express.Router();
const internshipController = require('../controllers/internshipController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, internshipSchemas } = require('../middlewares/validate');
const { uploadReport } = require('../middlewares/upload');

router.use(authenticate);
router.get('/', internshipController.list);
router.get('/:id', internshipController.detail);
router.get('/:id/report', internshipController.downloadReport);

router.post('/assign', authorize('admin'), validate(internshipSchemas.assign), internshipController.assign);
router.post('/:id/confirm', authorize('candidate'), validate(internshipSchemas.confirm), internshipController.confirm);
router.post('/:id/decline', authorize('candidate'), internshipController.decline);
router.put('/:id/logs/:week', authorize('candidate'), validate(internshipSchemas.log), internshipController.saveLog);
router.post('/:id/report', authorize('candidate'), uploadReport.single('file'), internshipController.submitReport);

router.patch('/:id/logs/:week/feedback', authorize('company', 'admin', 'lecturer'), validate(internshipSchemas.feedback), internshipController.feedbackLog);
router.put('/:id/company-evaluation', authorize('company'), validate(internshipSchemas.evaluate), internshipController.evaluate);
router.post('/:id/grade', authorize('admin', 'lecturer'), validate(internshipSchemas.grade), internshipController.grade);
router.post('/:id/stop', authorize('admin'), validate(internshipSchemas.stop), internshipController.stop);

module.exports = router;
