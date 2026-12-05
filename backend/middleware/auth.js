const jwt = require('jsonwebtoken');
const { jwtSecret, jwtAlgorithm } = require('../config/env');

const bearerToken = (req) => {
  const header = req.header('Authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
};

/** The user id in a valid token, or throws. */
function verify(token) {
  const decoded = jwt.verify(token, jwtSecret, { algorithms: [jwtAlgorithm] });
  // Tokens issued by the previous server used `id`; current tokens use `userId`.
  const userId = decoded.userId || decoded.id;
  if (!userId) throw new Error('Token has no user');
  return userId;
}

function authMiddleware(req, res, next) {
  const token = bearerToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  try {
    req.userId = verify(token);
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Your session has expired. Please sign in again.' });
  }
}

/** Sets req.userId when a valid token is sent, but lets anonymous requests through. */
function optionalAuth(req, res, next) {
  const token = bearerToken(req);
  if (token) {
    try {
      req.userId = verify(token);
    } catch {
      // treat an invalid or expired token as signed out
    }
  }
  next();
}

module.exports = authMiddleware;
module.exports.optionalAuth = optionalAuth;
