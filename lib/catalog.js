const DEFAULT_CATALOG = {
  printingRatePerPage: 10,
  services: [
    { id: 'kra', icon: '📄', title: 'KRA Application', cat: ['Popular Services', 'Government', 'Payments'], badge: 'Most Popular', priceLabel: 'Flexible', pricingType: 'flexible', items: ['PIN Registration', 'Filing Returns', 'Tax Compliance'] },
    { id: 'ecitizen', icon: '🏛️', title: 'eCitizen', cat: ['Popular Services', 'Government'], badge: 'Fast Track', priceLabel: 'Flexible', pricingType: 'flexible', items: ['Govt. Services', 'Permits', 'Business Registration'] },
    { id: 'sha', icon: '💚', title: 'SHA', cat: ['Popular Services', 'Government', 'Payments'], badge: 'Active', priceLabel: 'Flexible', pricingType: 'flexible', items: ['Registration', 'Premium Payment', 'Print Card'] },
    { id: 'chama', icon: '👥', title: 'Chama Registration', cat: ['Popular Services', 'Government'], badge: 'BOSL', priceLabel: 'Flexible', pricingType: 'flexible', items: ['New Chama', 'BOSL', 'Registration & Compliance'] },
    { id: 'helb', icon: '🎓', title: 'HELB', cat: ['Popular Services', 'Education'], badge: 'Students', priceLabel: 'Flexible', pricingType: 'flexible', items: ['Loan Application', 'Status Check', 'Clearance'] },
    { id: 'ntsa', icon: '🚗', title: 'NTSA', cat: ['Popular Services', 'Transport'], badge: 'TIMS / DL', priceLabel: 'Flexible', pricingType: 'flexible', items: ['Driving Licence', 'Vehicle Services', 'Smart DL'] },
    { id: 'printing', icon: '🖨️', title: 'Printing', cat: ['Printing & Docs', 'Payments'], badge: 'Per Page', priceLabel: 'Per Page', pricingType: 'per_page', items: ['High Quality Prints', 'Binding, Lamination', 'Scanning'] },
    { id: 'typing', icon: '✍️', title: 'Typing and Revision Service', cat: ['Printing & Docs', 'Education'], badge: 'Pro Docs', priceLabel: 'Flexible', pricingType: 'flexible', items: ['CVs', 'Assignments, Editing', 'Projects & Revision'] }
  ]
};

function buildClientsFromOrders(orders) {
  const map = new Map();
  for (const o of orders || []) {
    const key = (o.email || o.whatsapp || o.customerName || '').toLowerCase().trim();
    if (!key) continue;
    const prev = map.get(key) || {
      key,
      name: o.customerName,
      whatsapp: o.whatsapp,
      email: o.email || '',
      orderCount: 0,
      lastOrderId: o.id,
      lastSeen: o.createdAt
    };
    prev.orderCount += 1;
    if (new Date(o.createdAt) >= new Date(prev.lastSeen)) {
      prev.lastOrderId = o.id;
      prev.lastSeen = o.createdAt;
    }
    map.set(key, prev);
  }
  return Array.from(map.values());
}

module.exports = { DEFAULT_CATALOG, buildClientsFromOrders };
