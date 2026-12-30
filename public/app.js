const api = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: 'Falha na operação.' }));
    throw new Error(body.error || 'Falha na operação.');
  }
  return response.status === 204 ? null : response.json();
};

const $ = (selector) => document.querySelector(selector);
const today = new Date().toLocaleDateString('sv-SE');
const monthStart = today.slice(0, 8) + '01';
let start = monthStart;
let end = today;

const money = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));
const dateText = (value) => value ? new Intl.DateTimeFormat('pt-BR').format(new Date(`${value.slice(0, 10)}T12:00:00`)) : 'Sem data';
const normalizeAmount = (value) => String(value).trim().replace('R$', '').replaceAll('.', '').replace(',', '.');

function toast(message, error = false) {
  const element = $('#toast');
  element.textContent = message;
  element.className = `show${error ? ' error' : ''}`;
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => element.className = '', 3000);
}

function escaped(value) {
  const element = document.createElement('span');
  element.textContent = value ?? '';
  return element.innerHTML;
}

async function loadDashboard() {

  const query = new URLSearchParams();
  if (start) query.set('start_date', start);
  if (end) query.set('end_date', end);
  const [dashboard, payables, receivables] = await Promise.all([
    api(`/api/dashboard?${query}`),
    api('/api/payables?status=pending'),
    api('/api/receivables?status=pending')
  ]);
  $('#asOf').textContent = 'Até ' + dateText(end);
  $('#incomeTotal').textContent = money(dashboard.income);
  $('#expenseTotal').textContent = money(dashboard.expense);
  $('#resultTotal').textContent = money(dashboard.result);
  $('#balanceTotal').textContent = money(dashboard.balance_accumulated);
  $('#payablePending').textContent = money(dashboard.to_pay);
  $('#receivablePending').textContent = money(dashboard.to_receive);

  $('#overviewPayables').innerHTML = payables.length
    ? payables.slice(0, 5).map((item) => `<div class="list-row"><div><strong>${escaped(item.description)}</strong><br><span>${dateText(item.due_date)}${item.person_name ? ` · ${escaped(item.person_name)}` : ''}</span></div><strong>${money(item.amount)}</strong></div>`).join('')
    : '<div class="empty">Nenhuma conta pendente.</div>';
  $('#overviewReceivables').innerHTML = receivables.length
    ? receivables.slice(0, 5).map((item) => `<div class="list-row"><div><strong>${escaped(item.description)}</strong><br><span>${item.person_name ? escaped(item.person_name) : 'Pessoa não informada'} · ${dateText(item.due_date)}</span></div><strong>${money(item.amount)}</strong></div>`).join('')
    : '<div class="empty">Nenhum valor pendente.</div>';
}

async function loadTransactions() {
  const type = $('#transactionTypeFilter').value;
  const query = type ? `?type=${encodeURIComponent(type)}` : '';
  const rows = await api(`/api/transactions${query}`);
  const recent = type ? await api('/api/transactions') : rows;
  $('#recent').innerHTML = recent.slice(0, 4).map(item => `
    <div class="list-row"><div><strong>${escaped(item.description)}</strong><br><span>${dateText(item.effective_date)} · ${escaped(item.category_name || 'Sem categoria')}</span></div>
    <strong class="amount-${item.type}">${item.type === 'income' ? '+' : '−'} ${money(item.amount)}</strong></div>`).join('')
    || '<div class="empty">Nenhuma movimentação registrada.</div>';
  $('#transactionsTable').innerHTML = rows.length ? rows.map((item) => `
    <tr>
      <td>${dateText(item.effective_date)}</td>
      <td>${escaped(item.description)}</td>
      <td>${escaped(item.category_name || 'Sem categoria')}</td>
      <td class="${item.type === 'income' ? 'amount-income' : 'amount-expense'}">${item.type === 'income' ? '+' : '-'} ${money(item.amount)}</td>
      <td>${item.payable_id || item.receivable_id ? '' : `<button class="row-action" data-delete-transaction="${item.id}">Excluir</button>`}</td>
    </tr>`).join('') : '<tr><td colspan="5"><div class="empty">Nenhuma movimentação encontrada.</div></td></tr>';
}

async function loadPayables() {
  const status = $('#payableStatusFilter').value;
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const rows = await api(`/api/payables${query}`);
  $('#payablesTable').innerHTML = rows.length ? rows.map((item) => `
    <tr>
      <td>${dateText(item.due_date)}</td>
      <td>${escaped(item.description)}</td>
      <td>${escaped(item.person_name || 'Não informado')}</td>
      <td>${money(item.amount)}</td>
      <td><span class="status ${item.status}">${statusLabel(item.status)}</span></td>
      <td>${item.status === 'pending' ? `<button class="row-action" data-pay="${item.id}">Pagar</button> <button class="row-action" data-cancel-payable="${item.id}">Cancelar</button>` : ''}</td>
    </tr>`).join('') : '<tr><td colspan="6"><div class="empty">Nenhuma conta encontrada.</div></td></tr>';
}

async function loadReceivables() {
  const status = $('#receivableStatusFilter').value;
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const rows = await api(`/api/receivables${query}`);
  $('#receivablesTable').innerHTML = rows.length ? rows.map((item) => `
    <tr>
      <td>${dateText(item.due_date)}</td>
      <td>${escaped(item.description)}</td>
      <td>${escaped(item.person_name || 'Não informado')}</td>
      <td>${money(item.amount)}</td>
      <td><span class="status ${item.status}">${statusLabel(item.status)}</span></td>
      <td>${item.status === 'pending' ? `<button class="row-action" data-receive="${item.id}">Receber</button> <button class="row-action" data-cancel-receivable="${item.id}">Cancelar</button>` : ''}</td>
    </tr>`).join('') : '<tr><td colspan="6"><div class="empty">Nenhuma conta encontrada.</div></td></tr>';
}

function statusLabel(status) {
  return { pending: 'Pendente', paid: 'Pago', received: 'Recebido', cancelled: 'Cancelado' }[status] || status;
}

async function fillOptions() {
  const [categories, people] = await Promise.all([api('/api/categories'), api('/api/people')]);
  const categoryOptions = categories.map((item) => `<option value="${item.id}">${escaped(item.name)}</option>`).join('');
  const peopleOptions = people.map((item) => `<option value="${item.id}">${escaped(item.name)}</option>`).join('');
  document.querySelectorAll('select[name="category_id"]').forEach((select) => {
    select.insertAdjacentHTML('beforeend', categoryOptions);
  });
  document.querySelectorAll('select[name="person_id"]').forEach((select) => {
    select.insertAdjacentHTML('beforeend', peopleOptions);
  });
}

function switchView(view) {
  document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === view));
  document.querySelectorAll('.view').forEach((item) => item.classList.remove('active'));
  $(`#${view}View`).classList.add('active');
  $('#periodButton').hidden = view !== 'overview';
  window.scrollTo(0, 0);
  $('#viewTitle').textContent = { overview: 'Visão geral', transactions: 'Movimentações', payables: 'Contas a pagar', receivables: 'Contas a receber' }[view];
  if (view === 'overview') loadDashboard().catch(showError);
  if (view === 'transactions') loadTransactions().catch(showError);
  if (view === 'payables') loadPayables().catch(showError);
  if (view === 'receivables') loadReceivables().catch(showError);
}

function showError(error) {
  const form = $('#personDialog[open] form') || $('dialog[open] form');
  if (!form) return toast(error.message, true);
  if (!form.querySelector('output')) form.append(document.createElement('output'));
  form.querySelector('output').textContent = error.message;
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  dialog.querySelector('output')?.remove();
  dialog.showModal();
}

let personSelect;
document.querySelectorAll('.add-person').forEach(button => {
  button.onclick = () => {
    personSelect = button.form.elements.person_id;
    openDialog('personDialog');
  };
});
$('#personForm').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const save = form.querySelector('.primary');
  save.disabled = true;
  try {
    const person = await api('/api/people', {
      method: 'POST', body: JSON.stringify({ name: form.elements.name.value.trim() })
    });
    document.querySelectorAll('[name="person_id"]').forEach(select => {
      select.add(new Option(person.name, person.id));
    });
    personSelect.value = person.id;
    form.reset();
    $('#personDialog').close();
  } catch (error) {
    showError(error);
  } finally {
    save.disabled = false;
  }
};

async function submitForm(form, url) {
  const data = Object.fromEntries(new FormData(form));
  if (data.amount) data.amount = normalizeAmount(data.amount);
  if (data.category_id === '') delete data.category_id;
  if (data.person_id === '') delete data.person_id;
  const save = form.querySelector('.primary');
  save.disabled = true;
  try {
    await api(url, { method: 'POST', body: JSON.stringify(data) });
  } finally { save.disabled = false; }
  form.reset();
  form.closest('dialog').close();
  toast('Registro salvo.');
  refreshAll();
}

async function refreshAll() {
  await Promise.all([loadDashboard(), loadTransactions(), loadPayables(), loadReceivables()]).catch(showError);
}

document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => switchView(item.dataset.view)));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()));
$('#openMovementButton').addEventListener('click', () => openDialog('movementDialog'));
$('#openPayableButton').addEventListener('click', () => openDialog('payableDialog'));
$('#openReceivableButton').addEventListener('click', () => openDialog('receivableDialog'));
function labelPeriod() {
  $('#periodButton span').textContent = start === monthStart && end === today
    ? new Date().toLocaleDateString('pt-BR', {month:'long', year:'numeric'})
    : dateText(start) + ' – ' + dateText(end);
}
labelPeriod();
$('#periodButton').onclick = () => {
  $('#periodStart').value = start;
  $('#periodEnd').value = end;
  $('#periodEnd').min = start;
  openDialog('periodDialog');
};
$('#periodStart').oninput = event => $('#periodEnd').min = event.target.value;
$('#resetPeriod').onclick = () => {
  $('#periodStart').value = $('#periodEnd').min = monthStart;
  $('#periodEnd').value = today;
};
$('#periodForm').onsubmit = event => {
  event.preventDefault();
  start = $('#periodStart').value;
  end = $('#periodEnd').value;
  labelPeriod();
  $('#periodDialog').close();
  loadDashboard().catch(showError);
};
$('#privacy').onclick = event => {
  const hidden = document.body.classList.toggle('private');
  event.currentTarget.setAttribute('aria-label', hidden ? 'Mostrar valores' : 'Ocultar valores');
};
document.querySelectorAll('[data-go]').forEach(button => button.onclick = () => {
  const view = button.dataset.go;
  if (view !== 'transactions') {
    $('#' + view.slice(0,-1) + 'StatusFilter').value = 'pending';
  } else $('#transactionTypeFilter').value = '';
  switchView(view);
});
$('#transactionTypeFilter').addEventListener('change', () => loadTransactions().catch(showError));
$('#payableStatusFilter').addEventListener('change', () => loadPayables().catch(showError));
$('#receivableStatusFilter').addEventListener('change', () => loadReceivables().catch(showError));

$('#movementForm').addEventListener('submit', (event) => { event.preventDefault(); submitForm(event.currentTarget, '/api/transactions').catch(showError); });
$('#payableForm').addEventListener('submit', (event) => { event.preventDefault(); submitForm(event.currentTarget, '/api/payables').catch(showError); });
$('#receivableForm').addEventListener('submit', (event) => { event.preventDefault(); submitForm(event.currentTarget, '/api/receivables').catch(showError); });

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  try {
    if (button.dataset.deleteTransaction) {
      if (!confirm('Excluir esta movimentação?')) return;
      await api(`/api/transactions/${button.dataset.deleteTransaction}`, { method: 'DELETE' });
    } else if (button.dataset.pay) {
      if (!confirm('Confirmar o pagamento integral?')) return;
      await api(`/api/payables/${button.dataset.pay}/pay`, { method: 'POST', body: '{}' });
    } else if (button.dataset.receive) {
      if (!confirm('Confirmar o recebimento integral?')) return;
      await api(`/api/receivables/${button.dataset.receive}/receive`, { method: 'POST', body: '{}' });
    } else if (button.dataset.cancelPayable) {
      if (!confirm('Cancelar esta conta?')) return;
      await api(`/api/payables/${button.dataset.cancelPayable}/cancel`, { method: 'POST', body: '{}' });
    } else if (button.dataset.cancelReceivable) {
      if (!confirm('Cancelar esta conta?')) return;
      await api(`/api/receivables/${button.dataset.cancelReceivable}/cancel`, { method: 'POST', body: '{}' });
    } else return;
    toast('Operação concluída.');
    refreshAll();
  } catch (error) { showError(error); }
});

$('#todayLabel').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());
$('#periodStart').value = monthStart;
$('#periodEnd').value = today;
document.querySelectorAll('[name="effective_date"], [name="due_date"]').forEach((input) => { input.defaultValue = today; });

fillOptions().catch(showError);
refreshAll();
