const express = require('express');
const crypto = require('crypto');
const path = require('path');

const fs = require('fs');
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const MAIN_ADMIN_NAME = (process.env.MAIN_ADMIN_NAME || 'Ezra').trim();
const MAIN_ADMIN_PASS = process.env.MAIN_ADMIN_PASS || 'Ezra';
const TOKEN_SECRET =
  process.env.ADMIN_TOKEN_SECRET ||
  crypto.createHash('sha256').update(`${SUPABASE_KEY}|${MAIN_ADMIN_PASS}|ht_store`).digest('hex');

const USER_COOKIE = 'ht_user_session';
const SESSION_PEPPER = process.env.SESSION_PEPPER || '';

function hasSupabase() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

async function storeGet(storeKey, fallback) {
  if (!hasSupabase()) return fallback;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/ht_store?store_key=eq.${encodeURIComponent(storeKey)}&select=payload`,
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Cache-Control': 'no-store'
      }
    }
  );
  if (!res.ok) throw new Error(`Supabase GET ${storeKey} failed: ${res.status}`);
  const rows = await res.json();
  return rows.length ? rows[0].payload : fallback;
}

async function storeSet(storeKey, payload) {
  if (!hasSupabase()) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ht_store?on_conflict=store_key`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify([{ store_key: storeKey, payload, updated_at: new Date().toISOString() }])
  });
  if (!res.ok) throw new Error(`Supabase SET ${storeKey} failed: ${res.status}`);
}

function signToken(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  if (parsed.exp && Date.now() > parsed.exp) return null;
  return parsed;
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function pepperInput(value) {
  return SESSION_PEPPER ? crypto.createHmac('sha256', SESSION_PEPPER).update(String(value)).digest('hex') : String(value);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pepperInput(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(pepperInput(password), salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

function normalizeAnswer(ans) {
  return String(ans || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function setUserCookie(res, payloadObj) {
  const token = signToken(payloadObj);
  res.cookie(USER_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER),
    maxAge: 1000 * 60 * 60 * 24 * 30
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, supabaseConfigured: hasSupabase(), time: new Date().toISOString() });
});

app.get('/api/auth/me', (req, res) => {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[USER_COOKIE]);
  if (!session || session.role !== 'user') {
    return res.status(401).json({ authenticated: false });
  }
  res.json({ authenticated: true, user: session.name, identifier: session.identifier });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    if (!hasSupabase()) return res.status(503).json({ error: 'Database not configured.' });
    const firstName = String(req.body?.firstName || '').trim();
    const secondName = String(req.body?.secondName || '').trim();
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const gender = String(req.body?.gender || '').trim();
    const dob = String(req.body?.dob || '').trim();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');
    const securityQuestion = String(req.body?.securityQuestion || '').trim();
    const securityAnswer = String(req.body?.securityAnswer || '').trim();

    if (!firstName || !secondName || !identifier || !gender || !dob || !password || !securityQuestion || !securityAnswer) {
      return res.status(400).json({ error: 'All mandatory fields are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const users = await storeGet('users', []);
    const list = Array.isArray(users) ? users : [];
    if (list.some(u => String(u.identifier || '').toLowerCase() === identifier)) {
      return res.status(409).json({ error: 'An account with that email or username already exists.' });
    }

    const record = {
      id: crypto.randomUUID(),
      firstName,
      secondName,
      identifier,
      gender,
      dob,
      passwordHash: hashPassword(password),
      securityQuestion,
      securityAnswerHash: hashPassword(normalizeAnswer(securityAnswer)),
      createdAt: new Date().toISOString()
    };

    list.push(record);
    await storeSet('users', list);

    const fullName = `${firstName} ${secondName}`;
    setUserCookie(res, {
      role: 'user',
      id: record.id,
      name: fullName,
      identifier: record.identifier,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30
    });

    res.status(201).json({ ok: true, user: fullName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    if (!hasSupabase()) return res.status(503).json({ error: 'Database not configured.' });
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const users = await storeGet('users', []);
    const user = (Array.isArray(users) ? users : []).find(
      u => String(u.identifier || '').toLowerCase() === identifier
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const fullName = `${user.firstName} ${user.secondName}`;
    setUserCookie(res, {
      role: 'user',
      id: user.id,
      name: fullName,
      identifier: user.identifier,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30
    });

    const loginLogs = await storeGet('login_audit', []);
    const logs = Array.isArray(loginLogs) ? loginLogs : [];
    logs.push({
      userId: user.id,
      identifier: user.identifier,
      at: new Date().toISOString(),
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
    });
    await storeSet('login_audit', logs.slice(-200));

    res.json({ ok: true, user: fullName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/security-question', async (req, res) => {
  try {
    if (!hasSupabase()) return res.status(503).json({ error: 'Database not configured.' });
    const identifier = String(req.query?.identifier || '').trim().toLowerCase();
    const users = await storeGet('users', []);
    const user = (Array.isArray(users) ? users : []).find(
      u => String(u.identifier || '').toLowerCase() === identifier
    );
    if (!user || !user.securityQuestion) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    res.json({ securityQuestion: user.securityQuestion });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    if (!hasSupabase()) return res.status(503).json({ error: 'Database not configured.' });
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const securityAnswer = normalizeAnswer(req.body?.securityAnswer || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmNewPassword = String(req.body?.confirmNewPassword || '');

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({ error: 'New passwords do not match.' });
    }

    const users = await storeGet('users', []);
    const list = Array.isArray(users) ? users : [];
    const idx = list.findIndex(u => String(u.identifier || '').toLowerCase() === identifier);
    if (idx === -1) return res.status(404).json({ error: 'Account not found.' });

    const user = list[idx];
    if (!verifyPassword(securityAnswer, user.securityAnswerHash)) {
      return res.status(401).json({ error: 'Security answer does not match.' });
    }

    list[idx] = {
      ...user,
      passwordHash: hashPassword(newPassword),
      updatedAt: new Date().toISOString()
    };
    await storeSet('users', list);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


function getUserSession(req) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[USER_COOKIE]);
  if (!session || session.role !== 'user') return null;
  return session;
}

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(USER_COOKIE, { httpOnly: true, sameSite: 'lax' });
  res.json({ ok: true });
});


const ADMIN_COOKIE = 'ht_admin_session';

function getAdminSession(req) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[ADMIN_COOKIE]);
  if (!session || (session.role !== 'main_admin' && session.role !== 'co_admin' && session.role !== 'admin')) return null;
  return session;
}


function hashAdminPass(pass) {
  const crypto = require("crypto");
  const pepper = process.env.SESSION_PEPPER || process.env.ADMIN_TOKEN_SECRET || "ht_pepper";
  return crypto.createHmac("sha256", pepper).update(String(pass)).digest("hex");
}

function isMainAdmin(admin) {
  return Boolean(admin && admin.role === "main_admin");
}

app.get('/api/admin/co-admins', async (req, res) => {
  try {
    const admin = getAdminSession(req);
    if (!isMainAdmin(admin)) return res.status(403).json({ error: "Main admin privileges required." });
    const list = await storeGet('co_admins', []);
    const safe = (Array.isArray(list) ? list : []).map(({ passwordHash, ...rest }) => rest);
    res.json({ coAdmins: safe });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/admin/co-admins', async (req, res) => {
  try {
    const admin = getAdminSession(req);
    if (!isMainAdmin(admin)) return res.status(403).json({ error: "Main admin privileges required." });
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");
    const enabled = req.body?.enabled !== false;
    if (!name || password.length < 4) return res.status(400).json({ error: "Name and password (min 4 chars) required." });
    const list = await storeGet('co_admins', []);
    const arr = Array.isArray(list) ? list : [];
    if (arr.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
      return res.status(409).json({ error: "Co-admin name already exists." });
    }
    const item = { id: "ca_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7), name, passwordHash: hashAdminPass(password), enabled, createdAt: new Date().toISOString() };
    arr.push(item);
    await storeSet('co_admins', arr);
    const { passwordHash, ...safe } = item;
    res.json({ ok: true, coAdmin: safe });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/admin/co-admins/:id', async (req, res) => {
  try {
    const admin = getAdminSession(req);
    if (!isMainAdmin(admin)) return res.status(403).json({ error: "Main admin privileges required." });
    const list = await storeGet('co_admins', []);
    const arr = Array.isArray(list) ? list : [];
    const idx = arr.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Co-admin not found." });
    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : arr[idx].name;
    if (!nextName) return res.status(400).json({ error: "Name cannot be empty." });
    const nextHash = req.body?.password ? hashAdminPass(String(req.body.password)) : arr[idx].passwordHash;
    const nextEnabled = typeof req.body?.enabled === "boolean" ? req.body.enabled : arr[idx].enabled;
    arr[idx] = { ...arr[idx], name: nextName, passwordHash: nextHash, enabled: nextEnabled, updatedAt: new Date().toISOString() };
    await storeSet('co_admins', arr);
    const { passwordHash, ...safe } = arr[idx];
    res.json({ ok: true, coAdmin: safe });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/admin/co-admins/:id', async (req, res) => {
  try {
    const admin = getAdminSession(req);
    if (!isMainAdmin(admin)) return res.status(403).json({ error: "Main admin privileges required." });
    const list = await storeGet('co_admins', []);
    const arr = Array.isArray(list) ? list : [];
    const filtered = arr.filter((x) => x.id !== req.params.id);
    await storeSet('co_admins', filtered);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/admin/login', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const pass = String(req.body?.password || '');
  let role = "main_admin";
if (name === MAIN_ADMIN_NAME && pass === MAIN_ADMIN_PASS) {
  role = "main_admin";
} else {
  const coList = await storeGet("co_admins", []);
  const match = (Array.isArray(coList) ? coList : []).find((c) => c.enabled && c.name.toLowerCase() === name.toLowerCase() && c.passwordHash === hashAdminPass(pass));
  if (!match) return res.status(401).json({ error: "Invalid admin credentials or account disabled." });
  role = "co_admin";
}
if (false) {
  }
  const token = signToken({ role, name, exp: Date.now() + 1000 * 60 * 60 * 12 });
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER),
    maxAge: 1000 * 60 * 60 * 12
  });
  res.json({ ok: true, admin: name, role });
});

app.get('/api/admin/me', (req, res) => {
  const admin = getAdminSession(req);
  if (!admin) return res.status(401).json({ authenticated: false });
  res.json({ authenticated: true, admin: admin.name, role: admin.role || 'co_admin' });
});

app.get('/api/admin/chat-feed', async (req, res) => {
  try {
    if (!getAdminSession(req)) return res.status(401).json({ error: 'Unauthorized' });
    const indexed = await storeGet('chat_alarm_index', null);
    const orders = (await storeGet('service_requests', [])) || [];
    const orderMap = new Map((Array.isArray(orders) ? orders : []).map((o) => [o.id, o]));
    if (Array.isArray(indexed) && indexed.length) {
      const messages = indexed.map((m) => {
        const o = orderMap.get(m.orderId) || (Array.isArray(orders) ? orders.slice().reverse().find((x) => x.service === m.service) : null);
        return { ...m, origin: o ? (o.origin || 'Dashboard Desk') : 'Chatroom', clientName: o ? o.fullName : '' };
      });
      return res.json({ messages });
    }
    res.json({ messages: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/orders', async (req, res) => {
  try {
    if (!getAdminSession(req)) return res.status(401).json({ error: 'Unauthorized' });
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    res.json({ orders: list.slice().reverse() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/orders/:id/agree', async (req, res) => {
  try {
    if (!getAdminSession(req)) return res.status(401).json({ error: 'Unauthorized' });
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const idx = list.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Order not found' });
    list[idx] = { ...list[idx], stage: 'agreed', status: 'Agreed - Awaiting Payment', agreedAt: new Date().toISOString() };
    await storeSet('service_requests', list);
    res.json({ ok: true, order: list[idx] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/orders/:id/deliver', async (req, res) => {
  try {
    if (!getAdminSession(req)) return res.status(401).json({ error: 'Unauthorized' });
    const { paymentApproved, downloadEnabled, deliverable } = req.body || {};
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const idx = list.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Order not found' });
    const current = list[idx];
    const nextDeliverable = deliverable && deliverable.dataUrl ? deliverable : current.deliverable || null;
    const approved = typeof paymentApproved === 'boolean' ? paymentApproved : Boolean(current.paymentApproved);
    const dlEnabled = typeof downloadEnabled === 'boolean' ? downloadEnabled : Boolean(current.downloadEnabled);
    list[idx] = {
      ...current,
      paymentApproved: approved,
      downloadEnabled: approved ? dlEnabled : false,
      deliverable: nextDeliverable,
      stage: approved ? 'completed' : current.stage,
      status: approved ? (dlEnabled ? 'Ready for Download' : 'Payment Confirmed (Download Locked)') : current.status,
      updatedAt: new Date().toISOString()
    };
    await storeSet('service_requests', list);
    res.json({ ok: true, order: list[idx] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/requests/:id/mpesa', async (req, res) => {
  try {
    const session = getUserSession(req);
    const admin = getAdminSession(req);
    if (!session && !admin) return res.status(401).json({ error: 'Unauthorized' });
    const message = String(req.body?.message || '').trim().slice(0, 1000);
    if (!message) return res.status(400).json({ error: 'M-Pesa message is required.' });
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const idx = list.findIndex((r) => r.id === req.params.id && r.userId === session.id);
    if (idx === -1) return res.status(404).json({ error: 'Order not found' });
    if (list[idx].stage !== 'agreed' && list[idx].stage !== 'payment_submitted') {
      return res.status(409).json({ error: 'Wait for the agent to mark the chat as Agreed first.' });
    }
    list[idx] = {
      ...list[idx],
      mpesaMessage: message,
      stage: 'payment_submitted',
      status: 'Payment Submitted - Awaiting Admin Verification',
      mpesaSubmittedAt: new Date().toISOString()
    };
    await storeSet('service_requests', list);
    res.json({ ok: true, order: list[idx] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/requests/:id/download', async (req, res) => {
  try {
    const session = getUserSession(req);
    const admin = getAdminSession(req);
    if (!session && !admin) return res.status(401).json({ error: 'Unauthorized' });
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const order = list.find((r) => r.id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!admin && order.userId !== session.id) return res.status(403).json({ error: 'Forbidden' });
    if (!admin && (!order.paymentApproved || !order.downloadEnabled || !order.deliverable?.dataUrl)) {
      return res.status(403).json({ error: 'Download is currently locked by admin.' });
    }
    const match = String(order.deliverable.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return res.status(400).json({ error: 'Invalid deliverable payload.' });
    const buf = Buffer.from(match[2], "base64");
    const safeName = String(order.deliverable.name || "deliverable.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");
    res.setHeader("Content-Type", match[1]);
    res.setHeader("Content-Disposition", "attachment; filename=\"" + safeName + "\"");
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/requests', async (req, res) => {
  try {
    const session = getUserSession(req);
    if (!session) return res.status(401).json({ error: 'Unauthorized' });
    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const mine = list.filter((r) => r.userId === session.id).slice(-50).reverse();
    res.json({ requests: mine });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/requests', async (req, res) => {
  try {
    const session = getUserSession(req);
    if (!session) return res.status(401).json({ error: 'Unauthorized' });
    if (!hasSupabase()) return res.status(503).json({ error: 'Database not configured.' });

    const service = String(req.body?.service || '').trim();
    const fullName = String(req.body?.fullName || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const notes = String(req.body?.notes || '').trim();
    const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 5) : [];

    if (!service || !fullName || !phone || !notes) {
      return res.status(400).json({ error: 'Full name, phone, and notes are required.' });
    }

    const all = await storeGet('service_requests', []);
    const list = Array.isArray(all) ? all : [];
    const record = {
      id: crypto.randomUUID(),
      userId: session.id,
      userIdentifier: session.identifier,
      service,
      idNumber: String(req.body?.idNumber || '').trim(),
      fullName,
      phone,
      email: String(req.body?.email || '').trim(),
      notes,
      files,
      stage: 'chatting',
      paymentApproved: false,
      downloadEnabled: false,
      deliverable: null,
      status: 'Chatting with Agent',
      createdAt: new Date().toISOString()
    };
    list.push(record);
    await storeSet('service_requests', list.slice(-500));
    res.status(201).json({ ok: true, id: record.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function chatThreadKey(orderId, service) {
  const oid = String(orderId || '').trim();
  if (oid) return 'order:' + oid;
  return String(service || 'General Service').trim() || 'General Service';
}

let chatWriteQueue = Promise.resolve();
function withChatLock(fn) {
  const next = chatWriteQueue.then(fn, fn);
  chatWriteQueue = next.catch(() => {});
  return next;
}

function readMergedThread(threads, orderId, service) {
  const oid = String(orderId || '').trim();
  const svc = String(service || 'General Service').trim() || 'General Service';
  const a = oid && Array.isArray(threads['order:' + oid]) ? threads['order:' + oid] : [];
  const b = Array.isArray(threads[svc]) ? threads[svc] : [];
  const map = new Map();
  for (const m of [...b, ...a]) {
    if (!m) continue;
    const key = m.id || (m.createdAt + '|' + (m.sender || '') + '|' + (m.text || ''));
    map.set(key, m);
  }
  return Array.from(map.values()).sort((x, y) => new Date(x.createdAt || 0) - new Date(y.createdAt || 0));
}

function roomStoreKey(orderId, service) {
  const oid = String(orderId || '').trim();
  if (oid) return 'chat_room_order_' + oid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const svc = String(service || 'General Service').trim() || 'General Service';
  return 'chat_room_svc_' + Buffer.from(svc).toString('base64url').slice(0, 64);
}
const roomQueues = new Map();
function withRoomLock(key, fn) {
  const prev = roomQueues.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  roomQueues.set(key, next.catch(() => {}));
  return next;
}

app.get('/api/chat', async (req, res) => {
  try {
    const orderId = String(req.query?.orderId || '').trim();
    const service = String(req.query?.service || 'General Service').trim() || 'General Service';
    const key = roomStoreKey(orderId, service);
    let messages = await storeGet(key, null);
    if (!Array.isArray(messages)) {
      const legacy = (await storeGet('chat_threads', {})) || {};
      messages = readMergedThread(legacy, orderId, service);
      if (messages.length) await storeSet(key, messages.slice(-120));
    }
    res.json({ messages: Array.isArray(messages) ? messages : [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORTAL_MAP = {
  ecitizen: 'eCitizen Services',
  sha: 'SHA Services',
  helb: 'HELB & School Forms',
  'ntsa-logo': 'NTSA Portal',
  ntsa: 'NTSA Portal',
  jobs: 'Job Applications',
  'cv-builder': 'CV & Resume Prep',
  training: 'ICT Training',
  'cyber-tips': 'Online Guides',
  downloads: 'Downloads',
  revision: 'Revision Materials'
};

app.get('/portal/:slug', (req, res) => {
  const session = getUserSession(req);
  if (req.params.slug === 'revision') return res.redirect('/revision.html');
  const label = PORTAL_MAP[req.params.slug] || 'General Service';
  const target = 'service.html?service=' + encodeURIComponent(label);
  if (!session) {
    return res.redirect('/auth.html?next=' + encodeURIComponent(target));
  }
  return res.redirect('/' + target);
});


const DEFAULT_REVISION_LINKS = {
  primary: '/dashboard.html',
  secondary: '/dashboard.html',
  colleges: '/dashboard.html',
  university: '/dashboard.html'
};

app.get('/api/revision-links', async (_req, res) => {
  try {
    const saved = await storeGet('revision_links', null);
    const links = { ...DEFAULT_REVISION_LINKS, ...(saved && typeof saved === "object" ? saved : {}) };
    res.json({ links });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/revision-links', async (req, res) => {
  try {
    if (!getAdminSession(req)) return res.status(401).json({ error: 'Unauthorized' });
    const incoming = req.body?.links || req.body || {};
    const clean = (val, fallback) => {
      const s = String(val || "").trim();
      if (!s) return fallback;
      if (s.startsWith("/") || /^https?:\/\//i.test(s)) return s;
      return fallback;
    };
    const links = {
      primary: clean(incoming.primary, DEFAULT_REVISION_LINKS.primary),
      secondary: clean(incoming.secondary, DEFAULT_REVISION_LINKS.secondary),
      colleges: clean(incoming.colleges, DEFAULT_REVISION_LINKS.colleges),
      university: clean(incoming.university, DEFAULT_REVISION_LINKS.university)
    };
    await storeSet('revision_links', links);
    res.json({ ok: true, links });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/admin@2026.html", (_req, res) => res.sendFile(path.join(__dirname, "public", "admin@2026.html")));

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`HighTech platform running on http://localhost:${PORT}`);
  if (!hasSupabase()) {
    console.warn('WARNING: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.');
  }
});
