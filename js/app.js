import { $, icon, today, addDays, formatDay, notify } from './utils.js';
import { openDatabase, snapshot } from './db.js';
import { renderInventory, renderProduct, warningDialog } from './inventory.js';
import { renderCalendar } from './calendar.js';
import { renderHistory } from './history.js';
import { renderSettings } from './settings.js';

const app = $('#app');
const nav = $('#nav');
const dialog = $('#modal');
const dateLabel = $('#today');
const navigation = [
  ['inventory', 'inventory', '在庫'], ['calendar', 'calendar', 'カレンダー'],
  ['history', 'history', '履歴'], ['settings', 'settings', '設定']
];
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('neko-home-updates') : null;
const warnings = [];
let data;
let queue = Promise.resolve();
let refreshPending = false;
let initialized = false;
let routeKey = '';
let lastDay = today();

$('#brand-icon').innerHTML = icon('cat', 28);
$('#settings-link').innerHTML = icon('settings', 21);
dateLabel.innerHTML = icon('calendar', 17) + '<span></span>';
nav.innerHTML = navigation.map(([route, glyph, label]) => '<a href="#' + route + '" data-route="' + route + '">' +
  icon(glyph, 21) + '<span>' + label + '</span></a>').join('');

function route() {
  const [view, argument] = location.hash.slice(1).split('/');
  const current = ['inventory', 'product', 'calendar', 'history', 'settings'].includes(view) ? view : 'inventory';
  return [current, argument];
}

function render() {
  if (!data) return;
  const [view, argument] = route();
  const selected = view === 'product' ? 'inventory' : view;
  const key = view + ':' + (view === 'product' ? argument : '');
  const routeChanged = key !== routeKey;
  routeKey = key;
  lastDay = today();
  $('span', dateLabel).textContent = formatDay(lastDay);
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.route === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (navigation.find(([id]) => id === selected)?.[2] || '') + ' | Neko Home';
  app.onclick = null;
  if (view === 'product') renderProduct(app, data, context, argument || 'new');
  else if (view === 'calendar') renderCalendar(app, data, context, argument);
  else if (view === 'history') renderHistory(app, data, context);
  else if (view === 'settings') renderSettings(app, data, context);
  else renderInventory(app, data, context);
  if (routeChanged) {
    window.scrollTo(0, 0);
    const heading = $('h1', app);
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
}

function restoreFocus(button) {
  const id = button?.closest('[data-product]')?.dataset.product;
  if (!id) return;
  const card = $('[data-product="' + CSS.escape(id) + '"]', app);
  const key = button.hasAttribute('data-delta') ? 'delta' : 'move';
  const action = card && button.dataset[key] && $('[data-' + key + '="' + CSS.escape(button.dataset[key]) + '"]', card);
  (action && !action.disabled ? action : card?.querySelector('[data-quantity]'))?.focus({ preventScroll: true });
}

function showWarning() {
  if (dialog.open || !warnings.length) return;
  warningDialog(warnings.shift(), data.schedules, context);
}

const context = {
  render,
  go(hash) {
    if (location.hash !== hash) history.pushState(null, '', hash);
  },
  run(work) {
    queue = queue.then(work).catch(error => notify(error.message || '操作を完了できませんでした。', true));
    return queue;
  },
  async changed(message, button) {
    channel?.postMessage('changed');
    data = await snapshot();
    refreshPending = false;
    render();
    restoreFocus(button);
    if (message) notify(message);
  },
  warn(entry) {
    if (!entry.warning) return;
    warnings.push(entry);
    showWarning();
  }
};

function refreshFromOtherTab() {
  const [view] = route();
  if (dialog.open || view === 'product' || view === 'settings' && app.contains(document.activeElement)) {
    refreshPending = true;
    return;
  }
  context.run(async () => {
    data = await snapshot();
    refreshPending = false;
    render();
  });
}

if (channel) channel.onmessage = refreshFromOtherTab;
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  if (warnings.length) showWarning();
  else if (refreshPending) refreshFromOtherTab();
  else refreshDay();
});
window.addEventListener('hashchange', () => {
  if (!initialized) return;
  if (dialog.open) dialog.close();
  if (refreshPending) refreshFromOtherTab();
  render();
});
function refreshDay() {
  const day = today();
  if (document.hidden || !initialized || lastDay === day) return;
  if (!dialog.open && route()[0] !== 'product') render();
  else $('span', dateLabel).textContent = formatDay(day);
}

function scheduleDayRefresh() {
  const midnight = new Date(addDays(today(), 1) + 'T00:00:00+09:00');
  setTimeout(() => {
    if (route()[0] === 'inventory') refreshDay();
    scheduleDayRefresh();
  }, midnight.getTime() - Date.now());
}

document.addEventListener('visibilitychange', refreshDay);

async function init() {
  try {
    await openDatabase();
    data = await snapshot();
    initialized = true;
    render();
    scheduleDayRefresh();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(error => {
        console.error(error);
        notify('オフライン用ファイルを準備できませんでした。', true);
      });
    }
  } catch (error) {
    console.error(error);
    app.innerHTML = '<section class="panel error-panel"><h1>データを読み込めませんでした</h1>' +
      '<p>ブラウザの保存設定を確認して、もう一度お試しください。</p>' +
      '<button type="button" class="button primary">再読み込み</button></section>';
    $('button', app).onclick = () => location.reload();
    notify(error.message || 'データの読み込みに失敗しました。', true);
  } finally {
    app.setAttribute('aria-busy', 'false');
  }
}
init();
