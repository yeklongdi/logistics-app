const express = require('express');
const { getDb } = require('../database/init');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// 获取定价列表
router.get('/pricing', (req, res) => {
  const db = getDb();
  const pricing = db.prepare('SELECT * FROM pricing ORDER BY id').all();
  res.json({ pricing });
});

// 获取系统设置（公开，供前端计算预估时间）
router.get('/settings', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const settings = {};
  rows.forEach(r => { settings[r.key] = r.value; });
  res.json({ settings });
});

// 创建订单
router.post('/orders', authRequired, (req, res) => {
  const {
    pickup_address,
    delivery_address,
    distance_meters,
    vehicle_type,
    scheduled_time,
    notes
  } = req.body;

  // 验证必填字段
  if (!pickup_address || !delivery_address || !distance_meters || !vehicle_type || !scheduled_time) {
    return res.status(400).json({ error: '请填写所有必填信息' });
  }

  if (distance_meters <= 0) {
    return res.status(400).json({ error: '距离无效，请先计算距离' });
  }

  const db = getDb();

  // 获取当前车型的单价
  const pricing = db.prepare('SELECT rate_per_meter FROM pricing WHERE vehicle_type = ?').get(vehicle_type);
  if (!pricing) {
    return res.status(400).json({ error: '无效的车型' });
  }

  const rate_per_meter = pricing.rate_per_meter;
  const total_price = Math.round(distance_meters * rate_per_meter * 100) / 100;

  const result = db.prepare(`
    INSERT INTO orders (user_id, pickup_address, delivery_address, distance_meters, vehicle_type, scheduled_time, rate_per_meter, total_price, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    pickup_address,
    delivery_address,
    distance_meters,
    vehicle_type,
    scheduled_time,
    rate_per_meter,
    total_price,
    notes || null
  );

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(result.lastInsertRowid);
  res.json({ success: true, order });
});

// 获取我的订单
router.get('/orders', authRequired, (req, res) => {
  const db = getDb();
  const orders = db.prepare(
    'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC'
  ).all(req.user.id);
  res.json({ orders });
});

// 获取单个订单详情
router.get('/orders/:id', authRequired, (req, res) => {
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(
    req.params.id, req.user.id
  );
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }
  res.json({ order });
});

module.exports = router;
