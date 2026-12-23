import { CATEGORIES, escapeHtml } from './helpers.js';
import { getCatalogState } from './catalog.js';

export function mountServicesGrid(filterBar, grid, onApply) {
  let activeCat = 'Popular Services';

  function renderFilters() {
    filterBar.innerHTML = CATEGORIES.map(c =>
      `<button class="filter-btn ${c === activeCat ? 'active' : ''}" type="button" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    ).join('');
    filterBar.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => { activeCat = btn.dataset.cat; renderFilters(); renderCards(); });
    });
  }

  function renderCards() {
    const services = getCatalogState().services;
    const list = activeCat === 'All Services' ? services : services.filter(s => (s.cat || []).includes(activeCat));
    grid.innerHTML = list.map(s => `
      <article class="svc-card">
        <div>
          <div class="svc-icon">${escapeHtml(s.icon || '⚡')}</div>
          <h3 style="margin:10px 0 4px">${escapeHtml(s.title)}</h3>
          <ul>${(s.items || []).map(i => `<li>• ${escapeHtml(i)}</li>`).join('')}</ul>
        </div>
        <div class="svc-foot">
          <span class="tag">${escapeHtml(s.priceLabel || s.badge || 'Flexible')}</span>
          <button class="btn apply-btn" type="button" data-title="${escapeHtml(s.title)}">Apply Now →</button>
        </div>
      </article>
    `).join('');
    grid.querySelectorAll('.apply-btn').forEach(btn => btn.addEventListener('click', () => onApply(btn.dataset.title)));
  }

  return { render: () => { renderFilters(); renderCards(); } };
}
