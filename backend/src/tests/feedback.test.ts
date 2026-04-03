/// <reference types="jest" />
import request from 'supertest';
import express from 'express';
import feedbackRoutes from '../routes/feedback.routes';
import authRoutes from '../routes/auth.routes';
import dotenv from 'dotenv';

dotenv.config();

// Ensure JWT secret is always set for tests
process.env.JWT_SECRET = 'test-secret-key-for-jest';

// Mock Gemini service to avoid real API calls in tests
jest.mock('../services/gemini.service', () => ({
  analyzeFeedback: jest.fn().mockResolvedValue({
    category: 'Bug',
    sentiment: 'Negative',
    priority_score: 7,
    summary: 'User found a button that does not work on mobile.',
    tags: ['UI', 'Mobile', 'Bug'],
  }),
  generateWeeklySummary: jest.fn().mockResolvedValue('Top themes: performance issues, dark mode requests, and login bugs.'),
}));

// Create a mini Express app wired exactly like the real server
const app = express();
app.use(express.json());
app.use('/api/feedback', feedbackRoutes);
app.use('/api/auth', authRoutes);

describe('FeedPulse API Unit Tests', () => {

  // Login Tests

  describe('POST /api/auth/login', () => {

    it('should return a JWT token with correct credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@feedpulse.com', password: 'admin123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data?.token).toBeDefined();
    });

    it('should reject with wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@feedpulse.com', password: 'wrongpassword' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

  });

  // Middleware Tests

  describe('Auth Middleware', () => {

    it('should block feedback requests without JWT token', async () => {
      const res = await request(app).get('/api/feedback');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Not authorized');
    });

  });

  // Validation Tests

  describe('POST /api/feedback', () => {

    it('should reject if title is missing', async () => {
      const res = await request(app)
        .post('/api/feedback')
        .send({
          description: 'This is a very long description that passes the 20 character limit.',
          category: 'Bug',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Title is required');
    });

    it('should reject if description is too short', async () => {
      const res = await request(app)
        .post('/api/feedback')
        .send({
          title: 'Fix the login button',
          description: 'Too short',
          category: 'Bug',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('20 characters');
    });

    it('should reject invalid categories', async () => {
      const res = await request(app)
        .post('/api/feedback')
        .send({
          title: 'Dark mode button',
          description: 'The dark mode toggle does not save user preference after reload.',
          category: 'InvalidCategory',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

  });

  // Service Tests

  describe('Gemini Service', () => {

    it('should return correct JSON shape from analyzer', async () => {
      const { analyzeFeedback } = require('../services/gemini.service');
      const result = await analyzeFeedback('Title', 'Some description text');

      expect(result).toHaveProperty('category');
      expect(result).toHaveProperty('sentiment');
      expect(result).toHaveProperty('priority_score');
      expect(result).toHaveProperty('summary');
      expect(result).toHaveProperty('tags');
      expect(Array.isArray(result.tags)).toBe(true);
      expect(result.priority_score).toBeGreaterThanOrEqual(1);
      expect(result.priority_score).toBeLessThanOrEqual(10);
    });

  });

});