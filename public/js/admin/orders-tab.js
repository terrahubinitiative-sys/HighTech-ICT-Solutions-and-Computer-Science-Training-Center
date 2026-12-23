import { renderOrdersList } from './orders-list.js';
import { renderOrderChat } from './order-chat.js';
import { state } from './state.js';

export function renderOrdersTab(container, onRefresh, onUnauthorized) {
  container.innerHTML = `
    <div class="messenger-grid">
      <div class="panel" id="ordersListBox"></div>
      <div class="panel" id="orderChatBox"></div>
    </div>
  `;
  const listBox = container.querySelector('#ordersListBox');
  const chatBox = container.querySelector('#orderChatBox');

  function paint() {
    renderOrdersList(
      listBox,
      (id) => { state.selectedOrderId = id; paint(); },
      (f) => { state.orderFilter = f; paint(); }
    );
    renderOrderChat(chatBox, onRefresh, onUnauthorized);
  }
  paint();
}
