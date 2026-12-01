const express = require('express');
const router = express.Router();
const jobAlertController = require('../controllers/jobAlertController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, jobAlertSchemas } = require('../middlewares/validate');

router.use(authenticate, authorize('candidate'));

router.get('/', jobAlertController.listAlerts);
router.get('/recommendations', jobAlertController.recommendations);
router.post('/', validate(jobAlertSchemas.create), jobAlertController.createAlert);
router.patch('/:id', validate(jobAlertSchemas.update), jobAlertController.updateAlert);
router.delete('/:id', jobAlertController.deleteAlert);

module.exports = router;
