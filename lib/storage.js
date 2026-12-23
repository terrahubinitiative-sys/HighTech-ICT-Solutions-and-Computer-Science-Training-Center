const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function readJson(filename, fallback) {
  const full = path.join(DATA_DIR, filename);
  try {
    if (!fs.existsSync(full)) return fallback;
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    const bak = full + '.bak';
    if (fs.existsSync(bak)) {
      try { return JSON.parse(fs.readFileSync(bak, 'utf8')); } catch {}
    }
    return fallback;
  }
}

function writeJsonAtomic(filename, data) {
  const full = path.join(DATA_DIR, filename);
  const tmp = full + '.tmp';
  const bak = full + '.bak';
  const payload = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmp, payload, 'utf8');
  if (fs.existsSync(full)) fs.copyFileSync(full, bak);
  fs.renameSync(tmp, full);
}

module.exports = { DATA_DIR, UPLOAD_DIR, readJson, writeJsonAtomic };
