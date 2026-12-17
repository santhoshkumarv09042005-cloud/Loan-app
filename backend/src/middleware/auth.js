import jwt from 'jsonwebtoken';
import { loadAuthContext } from './authz.js';

const JWT_SECRET = process.env.JWT_SECRET || 'financepro_dev_secret_change_in_production';

export async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const auth = await loadAuthContext(decoded.id);
    if (!auth) {
      return res.status(401).json({ error: 'User no longer exists' });
    }
    if (auth.deactivated) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' });
    }
    req.auth = auth;
    req.user = {
      id: auth.userId,
      organization_id: auth.organizationId,
      branch_id: auth.branchId,
      email: auth.user.email,
      name: auth.user.name,
      role: auth.roleSlug || auth.user.role,
      branch_name: auth.user.branch_name,
    };
    next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      organization_id: user.organization_id,
      branch_id: user.branch_id ?? null,
      email: user.email,
      name: user.name,
      role: user.role,
      branch_name: user.branch_name,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}
