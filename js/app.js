import { $, icon, today, addDays, formatDay, notify, submit, confirmAction, now } from './utils.js';
import { openDatabase, snapshot, localSnapshot, replaceData, useCloudDatabase } from './db.js';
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
const localMode = new URLSearchParams(location.search).get('local') === '1';
const channel = localMode && 'BroadcastChannel' in window ? new BroadcastChannel('neko-home-updates') : null;
const warnings = [];
let data;
let queue = Promise.resolve();
let refreshPending = false;
let refreshQueued = false;
let settingsEdited = false;
let initialized = false;
let routeKey = '';
let lastDay = today();
let firebase;
let stopSync;
let activeDatabase;
let session = 0;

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
  settingsEdited = false;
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
  if (!data || dialog.open || !warnings.length) return;
  warningDialog(warnings.shift(), data.schedules, context);
}

const context = {
  localMode,
  logout: () => firebase.logout(),
  render,
  go(hash) {
    if (location.hash !== hash) history.pushState(null, '', hash);
  },
  run(work) {
    queue = queue.then(work).catch(error => notify(operationError(error), true));
    return queue;
  },
  async changed(message, button) {
    channel?.postMessage('changed');
    const currentSession = session;
    refreshPending = false;
    const updated = await snapshot();
    if (currentSession !== session) return;
    data = updated;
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

function editing() {
  return dialog.open || route()[0] === 'product' || route()[0] === 'settings' && settingsEdited;
}

function flushRefresh() {
  if (!refreshPending || refreshQueued || editing() || !localMode && !navigator.onLine) return;
  const currentSession = session;
  refreshQueued = true;
  context.run(async () => {
    try {
      if (currentSession !== session || !initialized || editing() || !refreshPending) return;
      refreshPending = false;
      const updated = await snapshot();
      if (currentSession !== session) return;
      if (editing()) {
        refreshPending = true;
        return;
      }
      data = updated;
      render();
    } finally {
      refreshQueued = false;
      flushRefresh();
    }
  });
}

function refreshFromOtherTab() {
  if (!initialized) return;
  refreshPending = true;
  flushRefresh();
}

if (channel) channel.onmessage = refreshFromOtherTab;
app.addEventListener('input', event => {
  if (event.target.closest('#profile-form, #custom-category, #custom-unit')) settingsEdited = true;
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  if (warnings.length) showWarning();
  else if (refreshPending) flushRefresh();
  else refreshDay();
});
window.addEventListener('hashchange', () => {
  if (!initialized) return;
  if (dialog.open) dialog.close();
  flushRefresh();
  render();
});
function refreshDay() {
  const day = today();
  if (document.hidden || !initialized || lastDay === day) return;
  if (!editing()) render();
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
window.addEventListener('online', refreshFromOtherTab);

function operationError(error) {
  if (error.code === 'permission-denied') return 'アクセスが許可されていません。ログインしたアカウントと Firestore のルールを確認してください。';
  if (['unavailable', 'deadline-exceeded'].includes(error.code)) return '同期できませんでした。接続を確認してください。';
  return error.message || '操作を完了できませんでした。';
}

function showGate(title, content) {
  nav.hidden = true;
  dateLabel.hidden = true;
  $('#settings-link').hidden = true;
  app.onclick = null;
  app.innerHTML = '<section class="panel account-panel"><h1>' + title + '</h1>' + content + '</section>';
  app.setAttribute('aria-busy', 'false');
  document.title = title + ' | Neko Home';
}

function openApp(currentData) {
  data = currentData;
  initialized = true;
  nav.hidden = false;
  dateLabel.hidden = false;
  $('#settings-link').hidden = false;
  app.setAttribute('aria-busy', 'false');
  render();
}

function showLogin() {
  showGate('ログイン',
    '<form id="login-form"><label class="field"><span>メールアドレス</span><input type="email" name="email" autocomplete="username" required></label>' +
    '<label class="field"><span>パスワード</span><input type="password" name="password" autocomplete="current-password" required></label>' +
    '<button type="submit" class="button primary">ログイン</button></form>' +
    '<p class="muted">同期済みの在庫や予定を表示します。</p>' +
    '<a class="button secondary" href="?local=1">この端末のデータを開く</a>');
  submit($('#login-form', app), async fields => {
    try {
      await (await loadFirebase()).login(fields.get('email').trim(), fields.get('password'));
    } catch (error) {
      if (error.code === 'auth/too-many-requests') throw new Error('ログイン試行が多すぎます。時間をおいてからお試しください。');
      if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(error.code)) {
        throw new Error('メールアドレスまたはパスワードを確認してください。');
      }
      throw new Error('ログインできませんでした。接続と Firebase の認証設定を確認してください。');
    }
  });
}

function loadFirebase() {
  return import('./firebase.js').then(sdk => {
    if (!firebase) {
      firebase = sdk;
      sdk.watchAccount(accountChanged);
    }
    return firebase;
  });
}

function watchSync(adapter, currentSession) {
  stopSync = adapter.watch(() => {
    if (session !== currentSession) return;
    if (initialized) refreshFromOtherTab();
    else context.run(() => readCloud(adapter, currentSession));
  }, error => {
    if (session !== currentSession) return;
    stopSync = undefined;
    notify(operationError(error), true);
  });
}

function showCloudSetup(adapter, currentSession) {
  showGate('同期を始める', '<p>このアカウントにはまだ同期データがありません。</p>' +
    '<div class="settings-actions"><button id="import-local" class="button primary">この端末のデータを取り込む</button>' +
    '<button id="start-empty" class="button secondary">空の状態で始める</button>' +
    '<button id="open-cloud" class="button secondary">クラウドのデータを開く</button></div>' +
    '<button id="cloud-logout" class="button secondary">ログアウト</button>');
  async function start(importLocal) {
    if (importLocal && !await confirmAction('この端末のデータを取り込みますか？',
      '在庫・予定・履歴・設定をこのアカウントに保存します。', '取り込む')) return;
    context.run(async () => {
      if (session !== currentSession) return;
      let backup = null;
      if (importLocal) {
        await openDatabase();
        const local = await localSnapshot();
        const timestamp = now();
        backup = { ...local, format: 'neko-home', version: 1, exportedAt: timestamp, updatedAt: timestamp };
      }
      if (session !== currentSession) return;
      await replaceData(backup, { firstImport: true });
      await readCloud(adapter, currentSession);
    });
  }
  $('#import-local', app).onclick = () => start(true);
  $('#start-empty', app).onclick = () => start(false);
  $('#open-cloud', app).onclick = () => context.run(() => readCloud(adapter, currentSession));
  $('#cloud-logout', app).onclick = () => context.run(context.logout);
}

async function readCloud(adapter, currentSession) {
  if (session !== currentSession) return;
  try {
    const current = await adapter.snapshot();
    if (session !== currentSession) return;
    if (current) openApp(current);
    else showCloudSetup(adapter, currentSession);
    if (!stopSync) watchSync(adapter, currentSession);
  } catch (error) {
    if (session !== currentSession) return;
    showGate('同期データを開けませんでした',
      '<button id="retry-cloud" class="button primary">再試行</button> ' +
      '<button id="cloud-logout" class="button secondary">ログアウト</button> ' +
      '<a class="button secondary" href="?local=1">この端末のデータを開く</a>');
    $('#retry-cloud', app).onclick = () => context.run(() => readCloud(adapter, currentSession));
    $('#cloud-logout', app).onclick = () => context.run(context.logout);
    notify(operationError(error), true);
  }
}

function accountChanged(user) {
  const currentSession = ++session;
  stopSync?.();
  stopSync = undefined;
  activeDatabase?.close();
  initialized = false;
  refreshPending = false;
  routeKey = '';
  data = undefined;
  warnings.length = 0;
  if (dialog.open) dialog.close();
  if (!user) {
    if (!$('#login-form', app)) showLogin();
    return;
  }
  showGate('同期データを確認しています', '<p role="status">読み込んでいます…</p>');
  activeDatabase = firebase.cloudDatabase(user.uid);
  useCloudDatabase(activeDatabase);
  const adapter = activeDatabase;
  context.run(() => readCloud(adapter, currentSession));
}

async function init() {
  scheduleDayRefresh();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      notify('オフライン用ファイルを準備できませんでした。', true);
    });
  }
  if (!localMode) {
    if (navigator.onLine) {
      showGate('ログイン状態を確認しています', '<p role="status">読み込んでいます…</p>' +
        '<a class="button secondary" href="?local=1">この端末のデータを開く</a>');
      loadFirebase().catch(showLogin);
    } else showLogin();
    return;
  }
  try {
    await openDatabase();
    openApp(await localSnapshot());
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
