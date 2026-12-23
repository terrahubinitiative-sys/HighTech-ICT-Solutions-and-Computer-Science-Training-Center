const state = { printingRatePerPage: 10, services: [] };

export async function loadCatalog() {
  try {
    const res = await fetch('/api/catalog');
    const data = await res.json();
    if (Number(data?.printingRatePerPage) > 0) state.printingRatePerPage = Number(data.printingRatePerPage);
    if (Array.isArray(data?.services)) state.services = data.services;
  } catch {}
  return state;
}

export function getCatalogState() {
  return state;
}
