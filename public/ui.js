const icons = {
  logo:'M4 18V12M10 18V7M16 18V3M22 18V10',
  overview:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  transactions:'M3 7h18l-4-4M21 17H3l4 4',
  payables:'M14 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M12 12l9-9m-6 0h6v6',
  receivables:'M14 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M21 3l-9 9m6 0h-6V6',
  plus:'M12 4v16M4 12h16',
  calendar:'M4 5h16q1 0 1 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 1-2M3 10h18M8 3v4m8-4v4',
  eye:'M2 12Q12-4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  income:'M19 5 5 19M5 7v12h12',
  expense:'M5 19 19 5M7 5h12v12',
  result:'M4 20v-6m7 6V5m7 15V9'
};
function icon(name) {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
