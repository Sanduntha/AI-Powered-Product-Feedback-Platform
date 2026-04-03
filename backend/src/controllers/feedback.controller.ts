import { Request, Response } from 'express';
import Feedback from '../models/Feedback';
import { analyzeFeedback, generateWeeklySummary } from '../services/gemini.service';

// ── Helper: Sanitize string input (strip HTML tags, trim) ──
const sanitize = (str: string): string => {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>/g, '').trim();
};

// POST /api/feedback — Submit new feedback (public)
export const createFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    const title = sanitize(req.body.title || '');
    const description = sanitize(req.body.description || '');
    const category = sanitize(req.body.category || '');
    const submitterName = req.body.submitterName ? sanitize(req.body.submitterName) : undefined;
    const submitterEmail = req.body.submitterEmail ? sanitize(req.body.submitterEmail) : undefined;

    // Validation (Requirement 1.3 & 4.5)
    if (!title) {
      res.status(400).json({ success: false, error: 'Title is required.', message: 'Validation failed' });
      return;
    }

    if (title.length > 120) {
      res.status(400).json({ success: false, error: 'Title must be 120 characters or less.', message: 'Validation failed' });
      return;
    }

    if (!description || description.length < 20) {
      res.status(400).json({ success: false, error: 'Description must be at least 20 characters long.', message: 'Validation failed' });
      return;
    }

    const validCategories = ['Bug', 'Feature Request', 'Improvement', 'Other'];
    if (!category || !validCategories.includes(category)) {
      res.status(400).json({ success: false, error: 'Category must be one of: Bug, Feature Request, Improvement, Other.', message: 'Validation failed' });
      return;
    }

    // Validate email format if provided
    if (submitterEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submitterEmail)) {
      res.status(400).json({ success: false, error: 'Invalid email format.', message: 'Validation failed' });
      return;
    }

    // Call Gemini AI (Requirement 2.1) — errors handled gracefully (Requirement 2.3)
    const aiData = await analyzeFeedback(title, description);

    // Save to Database
    const newFeedback = new Feedback({
      title,
      description,
      category,
      submitterName,
      submitterEmail,
      status: 'New',
      ai_category: aiData?.category || 'Unknown',
      ai_sentiment: aiData?.sentiment || 'Neutral',
      ai_priority: aiData?.priority_score || 5,
      ai_summary: aiData?.summary || 'AI analysis unavailable.',
      ai_tags: aiData?.tags || [],
      ai_processed: !!aiData
    });

    await newFeedback.save();
    res.status(201).json({ success: true, data: newFeedback, message: 'Feedback submitted successfully' });
  } catch (error) {
    console.error('Error saving feedback:', error);
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// GET /api/feedback — Get all feedback (admin, supports filters + pagination + sort + search)
export const getAllFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    const { category, status, sort, search, page = '1', limit = '10' } = req.query;

    // Build filter query
    const filter: any = {};
    if (category && category !== 'All') filter.category = category;
    if (status && status !== 'All') filter.status = status;

    // Search by keyword in title + ai_summary (Requirement 3.7)
    if (search && typeof search === 'string' && search.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { ai_summary: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    // Sorting (Requirement 3.6)
    let sortOption: any = { createdAt: -1 }; // default: newest first
    if (sort === 'priority') sortOption = { ai_priority: -1 };
    if (sort === 'sentiment') sortOption = { ai_sentiment: 1 };
    if (sort === 'oldest') sortOption = { createdAt: 1 };

    // Pagination (Requirement 3.9)
    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const pageSize = Math.max(1, Math.min(50, parseInt(limit as string) || 10));
    const skip = (pageNum - 1) * pageSize;

    const [feedbacks, total] = await Promise.all([
      Feedback.find(filter).sort(sortOption).skip(skip).limit(pageSize),
      Feedback.countDocuments(filter)
    ]);

    // Stats (Requirement 3.8) — computed from ALL feedback (unfiltered)
    const allFeedbacks = await Feedback.find();
    const totalFeedback = allFeedbacks.length;
    const openItems = allFeedbacks.filter(f => f.status !== 'Resolved').length;
    const avgPriority = totalFeedback > 0
      ? parseFloat((allFeedbacks.reduce((sum, f) => sum + (f.ai_priority || 0), 0) / totalFeedback).toFixed(1))
      : 0;

    // Most common tag
    const tagCounts: Record<string, number> = {};
    allFeedbacks.forEach(f => {
      (f.ai_tags || []).forEach(tag => {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      });
    });
    const mostCommonTag = Object.entries(tagCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';

    res.status(200).json({
      success: true,
      data: feedbacks,
      message: 'Feedback retrieved successfully',
      pagination: { page: pageNum, limit: pageSize, total, totalPages: Math.ceil(total / pageSize) },
      stats: { totalFeedback, openItems, avgPriority, mostCommonTag }
    });
  } catch (error) {
    console.error('Error fetching feedback:', error);
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// GET /api/feedback/:id — Get single feedback item
export const getFeedbackById = async (req: Request, res: Response): Promise<void> => {
  try {
    const feedback = await Feedback.findById(req.params.id);
    if (!feedback) {
      res.status(404).json({ success: false, error: 'Feedback not found.', message: 'Not found' });
      return;
    }
    res.status(200).json({ success: true, data: feedback, message: 'Feedback retrieved' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// PATCH /api/feedback/:id — Update status (admin only)
export const updateFeedbackStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status } = req.body;
    const validStatuses = ['New', 'In Review', 'Resolved'];

    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ success: false, error: 'Status must be one of: New, In Review, Resolved.', message: 'Validation failed' });
      return;
    }

    const updatedFeedback = await Feedback.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!updatedFeedback) {
      res.status(404).json({ success: false, error: 'Feedback not found.', message: 'Not found' });
      return;
    }

    res.status(200).json({ success: true, data: updatedFeedback, message: 'Status updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// DELETE /api/feedback/:id — Delete feedback (admin only)
export const deleteFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await Feedback.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Feedback not found.', message: 'Not found' });
      return;
    }
    res.status(200).json({ success: true, data: {}, message: 'Feedback deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// GET /api/feedback/summary — Get AI trend summary (Requirement 2.5)
export const getWeeklySummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentFeedback = await Feedback.find({ createdAt: { $gte: sevenDaysAgo } });

    if (recentFeedback.length === 0) {
      res.status(200).json({ success: true, data: { summary: 'No feedback received in the last 7 days.' }, message: 'No recent feedback' });
      return;
    }

    const aiSummary = await generateWeeklySummary(recentFeedback);
    res.status(200).json({ success: true, data: { summary: aiSummary }, message: 'Summary generated' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};

// POST /api/feedback/:id/reanalyze — Re-trigger AI analysis (Requirement 2.6)
export const reAnalyzeFeedback = async (req: Request, res: Response): Promise<void> => {
  try {
    const feedback = await Feedback.findById(req.params.id);
    if (!feedback) {
      res.status(404).json({ success: false, error: 'Feedback not found.', message: 'Not found' });
      return;
    }

    const aiData = await analyzeFeedback(feedback.title, feedback.description);

    if (!aiData) {
      res.status(500).json({ success: false, error: 'AI analysis failed. Please try again later.', message: 'AI Error' });
      return;
    }

    feedback.ai_category = aiData.category;
    feedback.ai_sentiment = aiData.sentiment;
    feedback.ai_priority = aiData.priority_score;
    feedback.ai_summary = aiData.summary;
    feedback.ai_tags = aiData.tags;
    feedback.ai_processed = true;
    await feedback.save();

    res.status(200).json({ success: true, data: feedback, message: 'AI re-analysis complete' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Internal server error.', message: 'Server Error' });
  }
};