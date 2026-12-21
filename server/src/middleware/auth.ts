import { Request, Response, NextFunction } from 'express';
import { AUTH_COOKIE_NAME, verifyToken } from '../utils/jwt.js';
import { User, IUser } from '../models/User.js';

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      userId?: string;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    const header = req.headers.authorization;
    const bearerToken = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = cookieToken || bearerToken;

    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const payload = verifyToken(token);
    const user = await User.findById(payload.userId);
    if (!user) {
      res.status(401).json({ success: false, message: 'Account no longer exists' });
      return;
    }

    req.user = user;
    req.userId = user._id.toString();
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
}
