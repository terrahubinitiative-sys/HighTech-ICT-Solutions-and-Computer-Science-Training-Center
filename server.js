const fs = require('fs');
require('dotenv').config();
const express = require('express');
const path = require('path');
const { UPLOAD_DIR, readJson, writeJsonAtomic } = require('./lib/storage');
const { hashPassword } = require('./lib/auth');
const { DEFAULT_CATALOG } = require('./lib/catalog');
const { syncStateToSupabase } = require('./lib/supabase-sync');
const seoRoutes = require('./routes/seo');
const createPublicRoutes = require('./routes/public-api');
const createAdminRoutes = require('./routes/admin-api');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

let config = readJson('config.json', null);
if (!config || !config.passwordHash) {
  config = {
    passwordHash: hashPassword(process.env.ADMIN_DEFAULT_PASS || 'cyber'),
    printingRatePerPage: 10,
    services: DEFAULT_CATALOG.services
  };
  writeJsonAtomic('config.json', config);
}
if (!Array.isArray(config.services) || !config.services.length) {
  config.services = DEFAULT_CATALOG.services;
}

if (!config.contact) {
  config.contact = {
    phone: "0700 123 456",
    email: "info@hightechict.co.ke",
    extraContacts: []
  };
  writeJsonAtomic("config.json", config);
}
const orders = readJson('orders.json', []);

const ctx = {
  UPLOAD_DIR,
  config,
  orders,
  persistAll() {
    writeJsonAtomic('config.json', ctx.config);
    writeJsonAtomic('orders.json', ctx.orders);
    syncStateToSupabase({ config: ctx.config, orders: ctx.orders });
  }
};

app.use(seoRoutes);
app.get('/api/assets-manifest', (req, res) => {
  const dir = path.join(__dirname, 'public', 'assets');
  try {
    const files = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(f => /.(png|jpe?g|webp|gif)$/i.test(f))
      : [];
    res.json(files);
  } catch {
    res.json([]);
  }
});
app.use('/apks', express.static(path.join(__dirname, 'public', 'apks')));
app.get('/api/apps', (req, res) => {
  const appsFile = path.join(__dirname, 'data', 'apps.json');
  const apkDir = path.join(__dirname, 'public', 'apks');
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(appsFile, 'utf8'));
  } catch {
    items = [];
  }
  const files = fs.existsSync(apkDir)
    ? fs.readdirSync(apkDir).filter(f => /.apk$/i.test(f))
    : [];
  const enriched = items.map(app => {
    if (app.type !== 'apk') return { ...app, available: true };
    const filename = String(app.url || '').split('/').pop();
    const matched = files.find(f => f.toLowerCase() === String(filename || '').toLowerCase());
    return {
      ...app,
      available: Boolean(matched),
      url: matched ? '/apks/' + matched : app.url
    };
  });
  res.json({ apps: enriched, apkFiles: files });
});
app.use('/api', createPublicRoutes(ctx));
app.use('/api/admin', createAdminRoutes(ctx));

app.listen(PORT, () => console.log(`HighTech ICT Server running on http://localhost:${PORT}`));
