import { adminFetch, setToken } from './api.js';
import { state } from './state.js';

export function mountLogin(container, onAuthenticated) {
  container.innerHTML = `
    <h2 style="margin:0 0 8px">Admin Login</h2>
    <p style="color:var(--muted);font-size:13px;margin:0 0 14px">
      Encrypted login (default: <strong>cyber</strong>). Change it anytime under Security.
    </p>
    <form id="loginForm">
      <input id="passInput" type="password" placeholder="Enter admin password" required />
      <button class="btn btn-lime" type="submit">Unlock Portal →</button>
    </form>
    <div id="loginMsg" style="margin-top:10px;font-size:13px;color:#f87171"></div>
  `;

  container.querySelector('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = container.querySelector('#passInput').value;
    const msg = container.querySelector('#loginMsg');
    msg.textContent = 'Checking...';
    const res = await adminFetch('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    if (!res.ok) {
      msg.textContent = res.data.error || 'Invalid password.';
      return;
    }
    setToken(res.data.token);
    state.printingRatePerPage = res.data.printingRatePerPage || 10;
    state.services = res.data.services || [];
    container.querySelector('#passInput').value = '';
    msg.textContent = '';
    onAuthenticated();
  });
}
