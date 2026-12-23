const express = require('express');
const fs = require('fs');
const path = require('path');
const { hashPassword, verifyPassword, createSession, requireAdmin } = require('../lib/auth');
const { buildClientsFromOrders } = require('../lib/catalog');

module.exports = function createAdminRoutes(ctx) {
  const router = express.Router();

  router.post('/login', (req, res) => {
    const password = String(req.body?.password || '');
    if (!verifyPassword(password, ctx.config.passwordHash)) {
      return res.status(401).json({ error: 'Invalid encrypted admin password.' });
    }
    const session = createSession(process.env.SESSION_TTL_HOURS || 24);
    res.json({
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
      printingRatePerPage: ctx.config.printingRatePerPage,
      services: ctx.config.services,
      totalOrders: ctx.orders.length
    });
  });

  router.get('/orders', requireAdmin, (req, res) => {
    res.json(ctx.orders);
  });

  router.get('/clients', requireAdmin, (req, res) => {
    res.json(buildClientsFromOrders(ctx.orders));
  });

  const patchOrder = (req, res) => {
    const found = ctx.orders.find(o => o.id.toUpperCase() === req.params.id.toUpperCase());
    if (!found) return res.status(404).json({ error: 'Order not found.' });
    if (req.body.decision && ['Pending', 'Approved', 'Rejected'].includes(req.body.decision)) {
      found.decision = req.body.decision;
      found.status = req.body.decision;
    }
    if (req.body.status) found.status = String(req.body.status);
    if (typeof req.body.adminNote === 'string') found.adminNote = req.body.adminNote;
    if (req.body.replyText && String(req.body.replyText).trim()) {
      found.messages = found.messages || [];
      found.messages.push({ sender: 'admin', text: String(req.body.replyText).trim(), at: new Date().toISOString() });
    }
    found.updatedAt = new Date().toISOString();
    ctx.persistAll();
    res.json(found);
  };

  router.patch('/orders/:id', requireAdmin, patchOrder);

  router.post('/orders/:id/deliverable', requireAdmin, (req, res) => {
    const found = ctx.orders.find(o => o.id.toUpperCase() === req.params.id.toUpperCase());
    if (!found) return res.status(404).json({ error: 'Order not found.' });
    const { fileName, base64Data } = req.body || {};
    const ext = path.extname(String(fileName || '')).toLowerCase();
    if (!['.pdf', '.doc', '.docx'].includes(ext)) {
      return res.status(400).json({ error: 'Only PDF, DOC, or DOCX files are supported.' });
    }
    const buf = Buffer.from(String(base64Data || ''), 'base64');
    if (!buf.length || buf.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'Invalid or oversized file (max 10MB).' });
    }
    const storedName = `${found.id}-${Date.now()}${ext}`;
    fs.writeFileSync(path.join(ctx.UPLOAD_DIR, storedName), buf);
    const now = new Date().toISOString();
    found.deliverable = { name: path.basename(fileName), storedName, uploadedAt: now };
    found.status = 'Completed';
    found.messages = found.messages || [];
    found.messages.push({ sender: 'admin', text: `Delivered file: ${found.deliverable.name}`, at: now });
    found.updatedAt = now;
    ctx.persistAll();
    res.json(found);
  });

  router.post("/contact", requireAdmin, (req, res) => {
    const phone = String(req.body?.phone || "").trim();
    const email = String(req.body?.email || "").trim();
    const extraContacts = Array.isArray(req.body?.extraContacts)
      ? req.body.extraContacts
          .map(c => ({
            label: String(c?.label || "Desk").trim(),
            value: String(c?.value || "").trim()
          }))
          .filter(c => c.value)
      : [];
    if (!phone || !email) {
      return res.status(400).json({ error: "Primary phone and email are required." });
    }
    ctx.config.contact = { phone, email, extraContacts };
    ctx.persistAll();
    res.json({ ok: true, contact: ctx.config.contact });
  });

  router.post("/pricing", requireAdmin, (req, res) => {
    const rate = Number(req.body?.printingRatePerPage);
    if (!Number.isFinite(rate) || rate < 1) return res.status(400).json({ error: 'Rate must be at least KES 1.' });
    ctx.config.printingRatePerPage = rate;
    ctx.persistAll();
    res.json({ ok: true, printingRatePerPage: ctx.config.printingRatePerPage });
  });

  router.post('/services', requireAdmin, (req, res) => {
    const { id, title, icon, badge, priceLabel, pricingType, category, items } = req.body || {};
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return res.status(400).json({ error: 'Service title is required.' });
    const type = ['flexible', 'per_page'].includes(pricingType) ? pricingType : 'flexible';
    const catName = String(category || 'Government').trim();
    const parsedItems = Array.isArray(items)
      ? items.map(s => String(s).trim()).filter(Boolean)
      : String(items || '').split(',').map(s => s.trim()).filter(Boolean);

    const idx = ctx.config.services.findIndex(s => s.id === id || s.title.toLowerCase() === cleanTitle.toLowerCase());
    if (idx >= 0) {
      ctx.config.services[idx] = {
        ...ctx.config.services[idx],
        title: cleanTitle,
        icon: String(icon || ctx.config.services[idx].icon || '⚡').trim(),
        badge: String(badge || ctx.config.services[idx].badge || 'Active').trim(),
        priceLabel: String(priceLabel || (type === 'per_page' ? 'Per Page' : 'Flexible')).trim(),
        pricingType: type,
        items: parsedItems.length ? parsedItems : ctx.config.services[idx].items
      };
    } else {
      ctx.config.services.push({
        id: cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString().slice(-4),
        icon: String(icon || '⚡').trim(),
        title: cleanTitle,
        cat: ['Popular Services', 'All Services', catName],
        badge: String(badge || 'New').trim(),
        priceLabel: String(priceLabel || (type === 'per_page' ? 'Per Page' : 'Flexible')).trim(),
        pricingType: type,
        items: parsedItems.length ? parsedItems : ['Fast Processing', 'Direct Support']
      });
    }
    ctx.persistAll();
    res.json({ ok: true, services: ctx.config.services });
  });

  router.delete('/services/:id', requireAdmin, (req, res) => {
    ctx.config.services = ctx.config.services.filter(s => s.id !== req.params.id);
    ctx.persistAll();
    res.json({ ok: true, services: ctx.config.services });
  });

  router.post('/password', requireAdmin, (req, res) => {
    const nextPass = String(req.body?.newPassword || '').trim();
    if (nextPass.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    ctx.config.passwordHash = hashPassword(nextPass);
    ctx.persistAll();
    res.json({ ok: true, message: 'Encrypted password updated and saved.' });
  });

  return router;
};
