require('dotenv').config();

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const { initDatabase } = require('./database/init');
const { optionalAuth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// 初始化数据库
initDatabase();

// 中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
  secret: process.env.JWT_SECRET || 'session_secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(optionalAuth);

// 静态文件
app.use(express.static(path.join(__dirname, 'public')));

// 视图引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ===== API 路由 =====
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));

// ===== 页面路由 =====

// 登录页
app.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('login', { user: null, error: null });
});

// 注册页
app.get('/register', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('register', { user: null, error: null });
});

// 首页 - 下单
app.get('/', (req, res) => {
  if (!req.user) return res.redirect('/login');
  const { getDb } = require('./database/init');
  const db = getDb();
  const pricing = db.prepare('SELECT * FROM pricing ORDER BY id').all();
  res.render('index', {
    user: req.user,
    pricing,
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || ''
  });
});

// 我的订单
app.get('/orders', (req, res) => {
  if (!req.user) return res.redirect('/login');
  res.render('orders', { user: req.user });
});

// 后台管理
app.get('/admin', (req, res) => {
  if (!req.user) return res.redirect('/login');
  if (req.user.role !== 'admin') return res.status(403).send('无权访问');
  const { getDb } = require('./database/init');
  const db = getDb();
  const pricing = db.prepare('SELECT * FROM pricing ORDER BY id').all();
  res.render('admin', { user: req.user, pricing });
});

// 启动
app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  物流下单系统已启动`);
  console.log(`  地址: http://localhost:${PORT}`);
  console.log(`  管理员: admin / admin123`);
  console.log(`========================================\n`);
});
