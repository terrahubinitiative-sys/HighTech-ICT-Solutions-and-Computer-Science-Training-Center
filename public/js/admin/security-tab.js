import { adminFetch } from './api.js';

export function renderSecurityTab(container, onUnauthorized) {
  container.innerHTML = `
    <h3 style="margin:0 0 8px">Change Admin Password</h3>
    <p style="color:var(--muted);font-size:13px;margin:0 0 12px">
      Passwords are hashed with Node.js <code>scrypt</code> + random salt and saved atomically in <code>data/config.json</code>.
    </p>
    <form id="passForm" class="row2">
      <input id="newPassInput" type="password" placeholder="New password (min 4 characters)" required />
      <button class="btn btn-lime" type="submit">Update Encrypted Password</button>
    </form>
    <div id="passMsg" style="margin-top:8px;font-size:13px"></div>
  `;

  container.querySelector('#passForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPassword = container.querySelector('#newPassInput').value.trim();
    const msg = container.querySelector('#passMsg');
    const res = await adminFetch('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
    if (res.status === 401) return onUnauthorized();
    msg.style.color = res.ok ? '#4ade80' : '#f87171';
    msg.textContent = res.data.message || res.data.error;
    if (res.ok) e.target.reset();
  });
}
