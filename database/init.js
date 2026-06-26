const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'logistics.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDatabase() {
  const db = getDb();

  // 用户表
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      role TEXT DEFAULT 'customer',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 定价表
  db.exec(`
    CREATE TABLE IF NOT EXISTS pricing (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_type TEXT NOT NULL,
      rate_per_meter REAL NOT NULL,
      description TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 订单表
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      pickup_address TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      distance_meters REAL NOT NULL,
      vehicle_type TEXT NOT NULL,
      scheduled_time DATETIME NOT NULL,
      rate_per_meter REAL NOT NULL,
      total_price REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 插入默认管理员（如果不存在）
  const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!adminExists) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO users (username, password_hash, email, role) VALUES (?, ?, ?, ?)').run(
      'admin', hash, 'admin@logistics.com', 'admin'
    );
    console.log('✓ 默认管理员账号已创建 (admin / admin123)');
  }

  // 系统设置表
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 插入默认设置（如果不存在）
  const settingsCount = db.prepare('SELECT COUNT(*) as count FROM settings').get();
  if (settingsCount.count === 0) {
    const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    insertSetting.run('transport_speed_kmh', '60');
    console.log('✓ 默认运输速度已设置 (60 公里/小时)');
  }

  // 插入默认定价（如果不存在）
  const pricingExists = db.prepare('SELECT COUNT(*) as count FROM pricing').get();
  if (pricingExists.count === 0) {
    const insertPricing = db.prepare('INSERT INTO pricing (vehicle_type, rate_per_meter, description) VALUES (?, ?, ?)');
    insertPricing.run('小型货车（2吨）', 0.05, '适合小件货物运输，载重2吨以内');
    insertPricing.run('中型货车（5吨）', 0.08, '适合中等货物运输，载重5吨以内');
    insertPricing.run('大型货车（10吨）', 0.12, '适合大宗货物运输，载重10吨以内');
    insertPricing.run('冷藏车', 0.15, '恒温运输，适合食品、药品等');
    console.log('✓ 默认定价数据已初始化');
  }

  console.log('✓ 数据库初始化完成');
  return db;
}

module.exports = { getDb, initDatabase };
