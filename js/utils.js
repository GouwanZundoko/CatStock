export const categories = ['猫のご飯', 'おやつ', '猫砂', '爪とぎ', '衛生用品', 'その他'];
export const units = ['個', '袋', '箱', '缶', '本', 'g', 'kg', 'L', 'その他'];
export const scheduleTypes = { shopping: '買い物', vet: '動物病院', other: 'その他' };
export const operations = { use: '使用', replenish: '補充', manual: '手動変更', purchase: '購入予定からの補充' };
export const productIcons = { '猫のご飯': 'bowl', 'おやつ': 'fish', '猫砂': 'box', '爪とぎ': 'scratch', '衛生用品': 'sparkle' };
export const scheduleIcons = { shopping: 'bag', vet: 'heart', other: 'calendar' };
const paths = {
  cat: '<path d="M4 12V4l5 4a10 10 0 0 1 6 0l5-4v8a8 8 0 1 1-16 0Z"/><path d="M9 13h.01M15 13h.01M10.8 16h2.4l-1.2 1zM2 15l4 1m16-1-4 1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3-.6 2.4-2 .9L4 5.5 2.5 8l1.8 1.8-.2 2.3L2 13.5 3 16l2.6-.1 1.6 1.7.1 2.5 2.7.9 1.6-2 2.3-.1 1.7 1.9 2.6-1.1-.1-2.5 1.5-1.7 2.6-.2.8-2.6-2.1-1.3-.5-2.3 1.6-1.9-1.7-2.3-2.3.9-2.1-1-.7-2.4z" transform="translate(0 .5) scale(.96)"/>',
  inventory: '<path d="M4 9h16l-1 11H5L4 9Zm4 3.5v3m4-3v3m4-3v3M3 9h18M7 9l3-5m7 5-3-5"/>',
  history: '<path d="M3 12a9 9 0 1 1 2.6 6.4M3 6v6h6m3-5v5l4 2"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-9 8 9 9 0 0 1-9-8Zm4 9h10M6 11l1-3 3 1 2-4 3 4 3-1 1 3m-9 4h4"/>',
  fish: '<path d="M3 12c4-7 10-7 15 0-5 7-11 7-15 0Zm15 0 4-4v8zM8 11h.01"/>',
  box: '<path d="M3 10h18l-2 10H5L3 10Zm0 0 3-5h12l3 5m-12 4h6m-5-6h4"/>',
  scratch: '<path d="M4 18h16v2H4zm5 0V6a3 3 0 0 1 6 0v12M9 8l6 2m-6 2 6 2m-6 2 5 2"/>',
  sparkle: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
  bag: '<path d="M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4"/>',
  heart: '<path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-4 4 1 9 8 15 7-6 12-11 8-15Z"/><path d="M8 12h8m-4-4v8"/>',
  warning: '<path d="m10.3 4.3-8 14a1.5 1.5 0 0 0 1.3 2.2h16.8a1.5 1.5 0 0 0 1.3-2.2l-8-14a2 2 0 0 0-3.4 0ZM12 9v4m0 3.5h.01"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5m0 4h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4zm10-10 4 4"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  sort: '<path d="M7 5v14m-3-3 3 3 3-3m7 3V5m-3 3 3-3 3 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5"/>'
};
export function icon(name, size = 20) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.inventory) + '</svg>';
}

export const $ = (selector, parent = document) => parent.querySelector(selector);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const number = value => new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 3 }).format(value);
export const quantityNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e9 && Math.round(value * 1000) / 1000 === value;
export const wholeQuantity = value => Number.isInteger(value) && value >= 0 && value <= 1e9;
export const rounded = value => Math.round(value * 1000) / 1000;

const japan = { timeZone: 'Asia/Tokyo' };
const dateParts = new Intl.DateTimeFormat('en-CA', { ...japan, year: 'numeric', month: '2-digit', day: '2-digit' });
function dayInJapan(date) {
  const parts = Object.fromEntries(dateParts.formatToParts(date).map(part => [part.type, part.value]));
  return parts.year.padStart(4, '0') + '-' + parts.month + '-' + parts.day;
}
export const today = () => dayInJapan(new Date());
export const dateObject = date => new Date(date + 'T12:00:00+09:00');
export const addDays = (date, days) => dayInJapan(new Date(dateObject(date).getTime() + days * 86400000));
export const formatDay = date => new Intl.DateTimeFormat('ja-JP', { ...japan, month: 'long', day: 'numeric', weekday: 'short' }).format(dateObject(date));
export const formatStamp = timestamp => new Intl.DateTimeFormat('ja-JP', { ...japan, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
export const timestampDay = timestamp => dayInJapan(new Date(timestamp));
export const dateValid = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '0001-01-01' && value <= '9999-12-31' && Number.isFinite(+dateObject(value)) && dayInJapan(dateObject(value)) === value;
export const timeValid = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const dateTimeValid = value => typeof value === 'string' && value.length === 16 && value[10] === 'T' && dateValid(value.slice(0, 10)) && timeValid(value.slice(11));

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

export function stockLevel(product) {
  if (product.redEnabled && product.quantity <= product.redLine) return 'red';
  if (product.yellowEnabled && product.quantity <= product.yellowLine) return 'yellow';
  return 'green';
}
export const levelText = { red: '在庫不足', yellow: '残りわずか', green: '在庫あり' };
export const scheduleOrder = (a, b) => (a.scheduledDate + (a.scheduledTime || '')).localeCompare(b.scheduledDate + (b.scheduledTime || ''));
export const upcoming = schedules => schedules.filter(item => item.status === 'pending' && item.scheduledDate >= today()).sort(scheduleOrder);
export const pendingPurchase = (schedules, productId) => schedules.filter(item => item.productId === productId && item.category === 'shopping' && item.status === 'pending').sort(scheduleOrder)[0];
export const extra = (base, custom) => [...new Set([...base, ...custom])];
export const options = (values, current) => values.map(value => '<option' + (value === current ? ' selected' : '') + '>' + esc(value) + '</option>').join('');
export const empty = (message, glyph = 'inventory') => '<div class="empty"><span class="empty-icon">' + icon(glyph, 25) + '</span><p>' + esc(message) + '</p></div>';

let toastTimer;
export function notify(message, error = false) {
  const dialog = $('#modal');
  if (error && dialog.open) {
    const inline = $('.modal-error', dialog);
    inline.hidden = false;
    inline.textContent = message;
    return;
  }
  const toast = $('#toast');
  toast.textContent = message;
  toast.className = 'toast visible' + (error ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, error ? 5500 : 2700);
}

export function modal(title, body) {
  const dialog = $('#modal');
  if (dialog.open) return null;
  dialog.innerHTML = '<div class="modal-inner"><div class="modal-head"><h2 id="modal-title">' + esc(title) + '</h2><button type="button" class="icon-button" data-dismiss aria-label="閉じる">' + icon('close') + '</button></div><p class="modal-error" role="alert" hidden></p>' + body + '</div>';
  dialog.querySelectorAll('[data-dismiss]').forEach(button => { button.onclick = () => dialog.close(); });
  dialog.showModal();
  return dialog;
}

export function confirmAction(title, message, actionLabel) {
  return new Promise(resolve => {
    const dialog = modal(title, '<p>' + esc(message) + '</p><form method="dialog" class="modal-actions"><button class="button secondary" value="cancel" autofocus>キャンセル</button><button class="button danger" value="confirm">' + esc(actionLabel) + '</button></form>');
    if (!dialog) return resolve(false);
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
  });
}

export function submit(form, handler) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.dataset.busy) return;
    const inline = $('.modal-error', form.closest('dialog') || form);
    if (inline) inline.hidden = true;
    form.dataset.busy = 'true';
    const buttons = [...form.querySelectorAll('[type="submit"]:not(:disabled)')];
    buttons.forEach(button => { button.disabled = true; });
    try { await handler(new FormData(form), event.submitter); }
    catch (error) { notify(error.message || '保存できませんでした。', true); }
    finally {
      delete form.dataset.busy;
      buttons.forEach(button => { button.disabled = false; });
    }
  });
}

export function field(label, name, value = '', attributes = '') {
  return '<label class="field"><span>' + label + '</span><input name="' + name + '" value="' + esc(value) + '" ' + attributes + '></label>';
}
export function area(label, name, value = '') {
  return '<label class="field"><span>' + label + '</span><textarea name="' + name + '" rows="3" maxlength="4000">' + esc(value) + '</textarea></label>';
}
export const numerical = 'type="number" min="0" max="1000000000" step="0.001" inputmode="decimal"';
export const wholeNumerical = 'type="number" min="0" max="1000000000" step="1" inputmode="numeric"';
export const positiveWholeNumerical = 'type="number" min="1" max="1000000000" step="1" inputmode="numeric"';
export const optional = '<small class="optional">任意</small>';
export const nullableNumber = value => value === '' || value === null ? null : Number(value);
