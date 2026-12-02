const express = require('express');
const router = express.Router();
const companyController = require('../controllers/companyController');
const { optionalAuth, authenticate, authorize } = require('../middlewares/auth');
const { validate, reviewSchemas } = require('../middlewares/validate');
const { uploadImage } = require('../middlewares/upload');
const candidateController = require('../controllers/candidateController');
const followController = require('../controllers/followController');
const companyMediaController = require('../controllers/companyMediaController');

router.get('/', companyController.getCompanies);
router.post('/upload-logo', authenticate, authorize('company'), uploadImage.single('image'), candidateController.uploadAvatar);
router.post('/upload-cover', authenticate, authorize('company'), uploadImage.single('image'), companyMediaController.uploadCover);
router.post('/photos', authenticate, authorize('company'), uploadImage.single('image'), companyMediaController.addPhoto);
router.delete('/photos/:photoId', authenticate, authorize('company'), companyMediaController.deletePhoto);
// /following phải đứng trước /:id
router.get('/following', authenticate, authorize('candidate'), followController.listFollowing);
router.post('/:id/follow', authenticate, authorize('candidate'), followController.follow);
router.delete('/:id/follow', authenticate, authorize('candidate'), followController.unfollow);
router.get('/:id', optionalAuth, companyController.getCompanyById);
router.get('/:id/reviews', companyController.getCompanyReviews);
router.post('/:id/reviews', authenticate, authorize('candidate'), validate(reviewSchemas.addReview), companyController.addCompanyReview);

module.exports = router;

