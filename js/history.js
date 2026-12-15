import { $, icon, esc, operations, formatStamp, timestampDay, number, empty, field } from './utils.js';

const filters = { product: '', operation: '', start: '', end: '' };

export function renderHistory(app, data, ctx) {
  const records = [...data.histories].sort((a, b) => b.operatedAt.localeCompare(a.operatedAt));
  const products = new Map(records.map(item => [item.productId, item.productName]));
  data.products.forEach(item => products.set(item.id, item.name));
  const filtered = records.filter(item => {
    const day = timestampDay(item.operatedAt);
    return (!filters.product || item.productId === filters.product) && (!filters.operation || item.operationType === filters.operation) &&
      (!filters.start || day >= filters.start) && (!filters.end || day <= filters.end);
  });
  const select = (name, label, entries) => '<label class="field"><span>' + label + '</span><select name="' + name + '">' +
    '<option value="">すべて</option>' + [...entries].map(([value, text]) => '<option value="' + esc(value) + '"' +
      (filters[name] === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select></label>';

  app.innerHTML = '<div class="page-head"><h1>在庫変更履歴</h1><span class="count">' + filtered.length +
    ' 件</span></div><form class="panel history-filters">' +
    select('product', '商品', products) + select('operation', '操作種別', Object.entries(operations)) +
    field('期間の開始', 'start', filters.start, 'type="date"') + field('期間の終了', 'end', filters.end, 'type="date"') +
    '<button type="reset" class="button secondary compact">絞り込みを解除</button></form>' +
    (filtered.length ? '<div class="history-list">' + filtered.map(item => {
      const delta = (item.changeQuantity > 0 ? '+' : item.changeQuantity < 0 ? '−' : '') + number(Math.abs(item.changeQuantity));
      return '<article class="history-item"><span class="history-icon ' + (item.changeQuantity > 0 ? 'increase' : 'decrease') + '">' +
        icon(item.changeQuantity > 0 ? 'plus' : 'minus') + '</span><div class="history-details"><h2>' + esc(item.productName) +
        '</h2><p>' + operations[item.operationType] + ' · ' + esc(item.operatorName || '操作者未設定') + ' · ' + esc(formatStamp(item.operatedAt)) +
        '</p>' + (item.memo ? '<p class="history-memo">' + esc(item.memo) + '</p>' : '') + '</div><div class="history-change"><strong>' +
        delta + '</strong><span>' + number(item.beforeQuantity) + ' → ' + number(item.afterQuantity) + '</span></div></article>';
    }).join('') + '</div>' : empty(records.length ? '条件に一致する履歴はありません。' : '在庫を変更すると、ここに履歴が表示されます。', 'history'));

  const form = $('form', app);
  form.onchange = event => {
    filters[event.target.name] = event.target.value;
    ctx.render();
    $('[name="' + event.target.name + '"]', app)?.focus();
  };
  form.onreset = event => {
    event.preventDefault();
    Object.keys(filters).forEach(key => { filters[key] = ''; });
    ctx.render();
    $('button[type="reset"]', app)?.focus();
  };
  form.onsubmit = event => event.preventDefault();
}
