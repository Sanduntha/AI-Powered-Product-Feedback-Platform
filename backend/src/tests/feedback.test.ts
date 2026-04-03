/// <reference types="jest" />
import request from 'supertest';
import express from 'express';
import feedbackRoutes from '../routes/feedback.routes';
import authRoutes from '../routes/auth.routes';
import dotenv from 'dotenv';

dotenv.config();

// Ensure JWT secret is always set for tests
process.env.JWT_SECRET = 'test-secret-key-for-jest';

// ── Mock the Gemini service so tests never hit the real API ──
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

describe('FeedPulse API — Unit Tests', () => {

  // ─────────────────────────────────────────────────────────
  // AUTH TESTS
  // ─────────────────────────────────────────────────────────

  describe('POST /api/auth/login', () => {

    it('Test 1 — should return a JWT token with correct credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@feedpulse.com', password: 'admin123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data?.token).toBeDefined();
    });

    it('Test 2 — should reject with wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@feedpulse.com', password: 'wrongpassword' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

  });

  // ─────────────────────────────────────────────────────────
  // AUTH MIDDLEWARE TESTS
  // ─────────────────────────────────────────────────────────

  describe('Auth Middleware', () => {

    it('Test 3 — GET /api/feedback should block request without JWT token', async () => {
      const res = await request(app).get('/api/feedback');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Not authorized');
    });

  });

  // ─────────────────────────────────────────────────────────
  // FEEDBACK VALIDATION TESTS
  // ─────────────────────────────────────────────────────────

  describe('POST /api/feedback', () => {

    it('Test 4 — should reject if title is missing', async () => {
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

    it('Test 5 — should reject if description is under 20 characters', async () => {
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

    it('Test 6 — should reject an invalid category', async () => {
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

  // ─────────────────────────────────────────────────────────
  // GEMINI SERVICE MOCK TEST
  // ─────────────────────────────────────────────────────────

  describe('Gemini Service', () => {

    it('Test 7 — analyzeFeedback mock returns correct JSON shape', async () => {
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