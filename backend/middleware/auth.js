const jwt = require('jsonwebtoken');
const jwtSecret = require('../config/jwtSecret');

const verifyToken = (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];

  if (!token) {
    return res.status(403).json({ message: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    req.userId = decoded.id;
    req.username = decoded.username;
    next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
};

module.exports = verifyToken;
