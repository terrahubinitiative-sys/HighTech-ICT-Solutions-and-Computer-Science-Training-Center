const express = require('express');
const fs = require('fs');
const path = require('path');

module.exports = function createPublicRoutes(ctx) {
  const router = express.Router();

  router.get('/catalog', (req, res) => {
    res.json({
      printingRatePerPage: ctx.config.printingRatePerPage,
      services: Array.isArray(ctx.config.services) && ctx.config.services.length ? ctx.config.services : [{"id":"web-apps-ai","title":"Web, Apps & AI Studio","icon":"AI","badge":"New Studio","priceLabel":"Custom Quote","cat":["Popular Services","All Services","Tech & AI"],"items":["Business, school & portal websites (PWAs)","Android/web apps & custom dashboards","AI assistants, automation & tech support"]}],
      contact: ctx.config.contact || { phone: "0700 123 456", email: "info@hightechict.co.ke", extraContacts: [] }
    });
  });

  router.post('/orders', (req, res) => {
    const { customerName, whatsapp, email, serviceName, priceLabel, pages, estimatedTotal, paymentRef, notes, fileName } = req.body || {};
    if (!customerName || !whatsapp || !serviceName) {
      return res.status(400).json({ error: 'Name, WhatsApp/service number, and service are required.' });
    }
    const id = 'HT-2026-' + Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();
    const record = {
      id,
      customerName: String(customerName).trim(),
      whatsapp: String(whatsapp).trim(),
      email: String(email || '').trim(),
      serviceName: Array.isArray(serviceName) ? String(serviceName[0] || "").trim() : String(serviceName).trim(),
      priceLabel: String(priceLabel || 'Flexible').trim(),
      pages: Number(pages) > 0 ? Number(pages) : null,
      estimatedTotal: Number(estimatedTotal) >= 0 ? Number(estimatedTotal) : null,
      paymentRef: String(paymentRef || 'Pending').trim(),
      fileName: String(fileName || 'None').trim(),
      notes: String(notes || '').trim(),
      status: 'Submitted',
      decision: 'Pending',
      adminNote: '',
      deliverable: null,
      messages: notes ? [{ sender: 'client', text: String(notes).trim(), at: now }] : [],
      createdAt: now,
      updatedAt: now
    };
    ctx.orders.unshift(record);
    ctx.persistAll();
    res.status(201).json(record);
  });

  router.get('/orders/:id', (req, res) => {
    const found = ctx.orders.find(o => o.id.toUpperCase() === req.params.id.toUpperCase());
    if (!found) return res.status(404).json({ error: 'Order not found.' });
    res.json({
      id: found.id,
      customerName: found.customerName,
      whatsapp: found.whatsapp,
      email: found.email,
      serviceName: found.serviceName,
      priceLabel: found.priceLabel,
      pages: found.pages,
      estimatedTotal: found.estimatedTotal,
      paymentRef: found.paymentRef,
      createdAt: found.createdAt,
      status: found.status,
      decision: found.decision,
      adminNote: found.adminNote,
      messages: found.messages || [],
      deliverable: found.deliverable ? { name: found.deliverable.name, uploadedAt: found.deliverable.uploadedAt } : null
    });
  });

  router.post('/orders/:id/messages', (req, res) => {
    const found = ctx.orders.find(o => o.id.toUpperCase() === req.params.id.toUpperCase());
    if (!found) return res.status(404).json({ error: 'Order not found.' });
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Message cannot be empty.' });
    found.messages = found.messages || [];
    found.messages.push({ sender: 'client', text, at: new Date().toISOString() });
    found.updatedAt = new Date().toISOString();
    ctx.persistAll();
    res.json({ ok: true, messages: found.messages });
  });

  router.get('/orders/:id/deliverable', (req, res) => {
    const found = ctx.orders.find(o => o.id.toUpperCase() === req.params.id.toUpperCase());
    if (!found || !found.deliverable) return res.status(404).json({ error: 'No deliverable uploaded yet.' });
    const diskPath = path.join(ctx.UPLOAD_DIR, found.deliverable.storedName);
    if (!fs.existsSync(diskPath)) return res.status(404).json({ error: 'File not found on disk.' });
    res.download(diskPath, found.deliverable.name);
  });

  return router;
};
