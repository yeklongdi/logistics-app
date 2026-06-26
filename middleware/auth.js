const jwt = require('jsonwebtoken');

// JWT 认证中间件
function authRequired(req, res, next) {
  const token = req.cookies?.token || req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    if (req.accepts('html')) {
      return res.redirect('/login');
    }
    return res.status(401).json({ error: '请先登录' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.clearCookie('token');
    if (req.accepts('html')) {
      return res.redirect('/login');
    }
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

// 管理员权限中间件
function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    if (req.accepts('html')) {
      return res.status(403).send('无权访问此页面');
    }
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}

// 可选认证（不强制，但有 token 就解析）
function optionalAuth(req, res, next) {
  const token = req.cookies?.token || req.headers.authorization?.replace('Bearer ', '');
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      // token 无效也不报错，继续以未登录状态处理
    }
  }
  next();
}

module.exports = { authRequired, adminRequired, optionalAuth };
