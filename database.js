const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'db.json');

function readDB() {
  if (!fs.existsSync(dbPath)) {
    const defaultData = {
      subjects: [],
      errors: []
    };
    writeDB(defaultData);
    return defaultData;
  }
  const data = fs.readFileSync(dbPath, 'utf8');
  return JSON.parse(data);
}

function writeDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
}

function getNextId(collection) {
  const data = readDB();
  const items = data[collection];
  if (items.length === 0) return 1;
  return Math.max(...items.map(item => item.id)) + 1;
}

function getCurrentTime() {
  return new Date().toISOString();
}

const db = {
  read: readDB,
  write: writeDB,
  getNextId,
  getCurrentTime
};

console.log('数据库初始化完成');

module.exports = db;
