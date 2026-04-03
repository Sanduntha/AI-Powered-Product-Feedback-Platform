import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createFeedback,
  getAllFeedback,
  getFeedbackById,
  updateFeedbackStatus,
  deleteFeedback,
  getWeeklySummary,
  reAnalyzeFeedback
} from '../controllers/feedback.controller';
import { protect } from '../middleware/auth.middleware';

const router = Router();

// Rate Limiter (Requirement 1.7): Max 5 requests per hour per IP for submissions
const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: { success: false, error: 'Too many submissions from this IP. Try again in an hour.', message: 'Rate limit exceeded' }
});

// ── Public Routes ───────────────────────────────────────
router.post('/', submitLimiter, createFeedback);

// ── Protected Admin Routes ──────────────────────────────
router.get('/summary', protect, getWeeklySummary);
router.get('/', protect, getAllFeedback);
router.get('/:id', protect, getFeedbackById);
router.patch('/:id', protect, updateFeedbackStatus);
router.delete('/:id', protect, deleteFeedback);
router.post('/:id/reanalyze', protect, reAnalyzeFeedback);

export default router;