const state = { printingRatePerPage: 10, services: [], contact: { phone: "0700 123 456", email: "info@hightechict.co.ke", extraContacts: [] } };

export async function loadCatalog() {
  try {
    const res = await fetch('/api/catalog');
    const data = await res.json();
    if (Number(data?.printingRatePerPage) > 0) state.printingRatePerPage = Number(data.printingRatePerPage);
    if (Array.isArray(data?.services)) state.services = data.services;
    if (data?.contact) state.contact = data.contact;
  } catch {}
  return state;
}

export function getCatalogState() {
  return state;
}
