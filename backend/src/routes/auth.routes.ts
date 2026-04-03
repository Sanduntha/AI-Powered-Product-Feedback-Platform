import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import dotenv from 'dotenv';

dotenv.config();

const router = Router();

// POST /api/auth/login — Admin login (returns JWT token)
router.post('/login', (req: Request, res: Response) => {
  const { email, password } = req.body;

  // Authenticate using predefined admin credentials
  const ADMIN_EMAIL = 'admin@feedpulse.com';
  const ADMIN_PASSWORD = 'admin123';

  if (!email || !password) {
    res.status(400).json({ success: false, error: 'Email and password are required.', message: 'Missing credentials' });
    return;
  }

  if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    const token = jwt.sign(
      { role: 'admin', email },
      process.env.JWT_SECRET as string,
      { expiresIn: '1d' }
    );
    res.status(200).json({ success: true, data: { token }, message: 'Login successful' });
  } else {
    res.status(401).json({ success: false, error: 'Invalid email or password.', message: 'Authentication failed' });
  }
});

export default router;
