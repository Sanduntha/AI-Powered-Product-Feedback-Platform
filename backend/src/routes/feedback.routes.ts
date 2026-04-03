import { Router } from 'express';
import { createFeedback, getAllFeedback } from '../controllers/feedback.controller';

const router = Router();

router.post('/', createFeedback);
router.get('/', getAllFeedback);

export default router;