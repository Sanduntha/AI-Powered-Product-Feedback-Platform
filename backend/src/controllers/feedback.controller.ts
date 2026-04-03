import { Request, Response } from 'express';
import Feedback from '../models/Feedback';
import { analyzeFeedback } from '../services/gemini.service';
import { generateWeeklySummary } from '../services/gemini.service';


// POST /api/feedback - Submit new feedback
export const createFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, category, submitterName, submitterEmail } = req.body;

    // 1. Basic Validation (Requirement 1.3)
    if (!title || !description || !category) {
      res.status(400).json({ success: false, error: 'Title, description, and category are required.' });
      return;
    }

    if (description.length < 20) {
      res.status(400).json({ success: false, error: 'Description must be at least 20 characters long.' });
      return;
    }

    // 2. Call Gemini AI (Requirement 2.1)
    const aiData = await analyzeFeedback(title, description);

    // 3. Save to Database (Requirement 2.2 & 2.3)
    const newFeedback = new Feedback({
      title,
      description,
      category,
      submitterName,
      submitterEmail,
      status: 'New',
      // If AI succeeds, save its data. If it fails, save gracefully without crashing.
      ai_category: aiData?.category || 'Unknown',
      ai_sentiment: aiData?.sentiment || 'Neutral',
      ai_priority: aiData?.priority_score || 5,
      ai_summary: aiData?.summary || 'AI analysis failed.',
      ai_tags: aiData?.tags || [],
      ai_processed: !!aiData
    });

    await newFeedback.save();

    res.status(201).json({ success: true, data: newFeedback });
  } catch (error) {
    console.error('Error saving feedback:', error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};

// GET /api/feedback - Get all feedback (for the admin dashboard)
export const getAllFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    // Fetch all feedback, sorted by newest first
    const feedbacks = await Feedback.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: feedbacks });
  } catch (error) {
    console.error('Error fetching feedback:', error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }  
};

// PATCH /api/feedback/:id - Update status (admin only)
export const updateFeedbackStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const updatedFeedback = await Feedback.findByIdAndUpdate(
      id, 
      { status }, 
      { new: true, runValidators: true }
    );

    if (!updatedFeedback) {
      res.status(404).json({ success: false, error: 'Feedback not found' });
      return;
    }

    res.status(200).json({ success: true, data: updatedFeedback });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};


// GET /api/feedback/summary - Get AI trend summary
export const getWeeklySummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Get feedback from the last 7 days
    const recentFeedback = await Feedback.find({ createdAt: { $gte: sevenDaysAgo } });

    if (recentFeedback.length === 0) {
      res.status(200).json({ success: true, summary: "No feedback received in the last 7 days." });
      return;
    }

    const aiSummary = await generateWeeklySummary(recentFeedback);
    res.status(200).json({ success: true, summary: aiSummary });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};