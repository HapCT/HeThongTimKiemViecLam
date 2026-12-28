const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const lecturerController = require('../controllers/lecturerController');
const companyMediaController = require('../controllers/companyMediaController');
const { authenticate, authorize } = require('../middlewares/auth');
const { validate, adminSchemas } = require('../middlewares/validate');

router.use(authenticate, authorize('admin'));

router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);
router.get('/lecturers', lecturerController.list);
router.post('/lecturers', validate(adminSchemas.createLecturer), lecturerController.create);
router.get('/jobs', adminController.getAdminJobs);
router.patch('/jobs/:id/review', adminController.reviewJob);
router.patch('/companies/:id/partner', validate(adminSchemas.partner), companyMediaController.setPartner);

module.exports = router;
