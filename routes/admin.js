const express = require('express');
const { getDb } = require('../database/init');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

// 所有管理接口都需要管理员权限
router.use(authRequired, adminRequired);

// 获取定价列表
router.get('/pricing', (req, res) => {
  const db = getDb();
  const pricing = db.prepare('SELECT * FROM pricing ORDER BY id').all();
  res.json({ pricing });
});

// 更新单个定价
router.put('/pricing/:id', (req, res) => {
  const { rate_per_meter, description } = req.body;
  const db = getDb();

  const existing = db.prepare('SELECT * FROM pricing WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: '定价记录不存在' });
  }

  db.prepare(`
    UPDATE pricing SET rate_per_meter = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(
    rate_per_meter ?? existing.rate_per_meter,
    description ?? existing.description,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM pricing WHERE id = ?').get(req.params.id);
  res.json({ success: true, pricing: updated });
});

// 添加新车型定价
router.post('/pricing', (req, res) => {
  const { vehicle_type, rate_per_meter, description } = req.body;

  if (!vehicle_type || rate_per_meter == null) {
    return res.status(400).json({ error: '车型名称和单价不能为空' });
  }

  const db = getDb();
  const result = db.prepare(
    'INSERT INTO pricing (vehicle_type, rate_per_meter, description) VALUES (?, ?, ?)'
  ).run(vehicle_type, rate_per_meter, description || '');

  const pricing = db.prepare('SELECT * FROM pricing WHERE id = ?').get(result.lastInsertRowid);
  res.json({ success: true, pricing });
});

// 删除车型定价
router.delete('/pricing/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM pricing WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// 获取所有订单
router.get('/orders', (req, res) => {
  const db = getDb();
  const orders = db.prepare(`
    SELECT o.*, u.username, u.phone as user_phone
    FROM orders o
    JOIN users u ON o.user_id = u.id
    ORDER BY o.created_at DESC
  `).all();
  res.json({ orders });
});

// 更新订单状态
router.put('/orders/:id/status', (req, res) => {
  const { status } = req.body;
  const validStatuses = ['pending', 'confirmed', 'in_transit', 'delivered', 'cancelled'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: '无效的状态值' });
  }

  const db = getDb();
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  res.json({ success: true, order });
});

// ===== 用户管理 =====

// 获取所有用户
router.get('/users', (req, res) => {
  const db = getDb();
  const users = db.prepare(`
    SELECT id, username, email, phone, role, created_at,
           (SELECT COUNT(*) FROM orders WHERE user_id = users.id) as order_count
    FROM users ORDER BY created_at DESC
  `).all();
  res.json({ users });
});

// 修改用户角色（提拔/撤销管理员）
router.put('/users/:id/role', (req, res) => {
  const { role } = req.body;
  if (!['customer', 'admin'].includes(role)) {
    return res.status(400).json({ error: '无效的角色值' });
  }

  if (req.user.id === parseInt(req.params.id)) {
    return res.status(400).json({ error: '不能修改自己的角色' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  res.json({ success: true, user: { id: user.id, username: user.username, role } });
});

// ===== 系统设置 =====

// 获取所有设置
router.get('/settings', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value, updated_at FROM settings').all();
  const settings = {};
  rows.forEach(r => { settings[r.key] = { value: r.value, updated_at: r.updated_at }; });
  res.json({ settings });
});

// 更新设置
router.put('/settings', (req, res) => {
  const { transport_speed_kmh } = req.body;
  const db = getDb();

  if (transport_speed_kmh !== undefined) {
    const speed = parseFloat(transport_speed_kmh);
    if (isNaN(speed) || speed <= 0) {
      return res.status(400).json({ error: '运输速度必须大于0' });
    }
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP')
      .run('transport_speed_kmh', String(speed), String(speed));
  }

  // 返回更新后的设置
  const rows = db.prepare('SELECT key, value, updated_at FROM settings').all();
  const settings = {};
  rows.forEach(r => { settings[r.key] = { value: r.value, updated_at: r.updated_at }; });
  res.json({ success: true, settings });
});

// 删除用户
router.delete('/users/:id', (req, res) => {
  if (req.user.id === parseInt(req.params.id)) {
    return res.status(400).json({ error: '不能删除自己的账号' });
  }

  const db = getDb();
  db.prepare('DELETE FROM orders WHERE user_id = ?').run(req.params.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
