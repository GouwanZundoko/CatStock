import {
  $, icon, esc, number, today, addDays, formatDay, timestampDay, stockLevel, levelText, productIcons, scheduleIcons,
  upcoming, empty, categories, units, extra, options, safeUrl, pendingPurchase, modal, submit, field,
  area, numerical, wholeNumerical, optional, nullableNumber, confirmAction, notify, quantityNumber
} from './utils.js';
import { newProduct, newSchedule, adjustStock, saveProduct, saveSchedule, productOrder, moveProduct, deleteProducts } from './db.js';
import { completeEvent } from './calendar.js';

let filter = '';
let sorting = 'custom';
let reorder = false;
const foodCategory = value => value === '猫のご飯' || value === 'おやつ';
const illustration = '<div class="hero-art" aria-hidden="true"><div class="art-ring ring-a"></div><div class="art-ring ring-b"></div><span class="art-star art-star-a">✦</span><span class="art-star art-star-b">✧</span><div class="art-tail"></div><div class="art-cat"><div class="art-ear ear-left"></div><div class="art-ear ear-right"></div><div class="art-face"><i class="art-eye eye-left"></i><i class="art-eye eye-right"></i><i class="art-nose"></i><i class="art-cheek cheek-left"></i><i class="art-cheek cheek-right"></i></div></div><div class="art-box"><span>' + icon('heart', 22) + '</span></div><div class="art-paw paw-left"></div><div class="art-paw paw-right"></div></div>';

function summaryCard(glyph, color, label, value, unit = '', href = '') {
  const inner = '<span class="summary-icon ' + color + '">' + icon(glyph, 20) + '</span><div class="summary-text"><span>' +
    label + '</span><strong>' + esc(value) + (unit ? '<small>' + unit + '</small>' : '') + '</strong></div>';
  return href ? '<a class="summary-card" href="' + href + '">' + inner + '</a>' : '<div class="summary-card">' + inner + '</div>';
}

function productCard(item, ordered, purchase, purchasedToday) {
  const level = stockLevel(item);
  const id = esc(item.id);
  const days = foodCategory(item.category) && item.dailyConsumption > 0 && item.dailyConsumptionUnit === item.unit
    ? '<p class="supply-days">' + icon('clock', 15) + '約 ' + number(Math.floor(item.quantity / item.dailyConsumption * 10) / 10) + ' 日分</p>' : '';
  const position = ordered.findIndex(product => product.id === item.id);
  const orderButtons = reorder ? '<div class="order-controls"><button type="button" class="button secondary compact" data-move="-1"' +
    (position === 0 ? ' disabled' : '') + '>前へ</button><button type="button" class="button secondary compact" data-move="1"' +
    (position === ordered.length - 1 ? ' disabled' : '') + '>後へ</button></div>' : '';
  const purchaseActions = purchase || purchasedToday ? '<div class="product-purchase">' +
    (purchasedToday ? '<span class="status-pill green"><i></i>本日購入済</span>' : '') +
    (purchase ? '<button type="button" class="button secondary compact" data-complete-purchase aria-label="' +
      esc(item.name) + 'の購入を完了">' + icon('check', 16) + '購入を完了</button>' : '') + '</div>' : '';
  return '<article class="product-card ' + level + '" data-product="' + id + '">' +
    '<div class="product-top"><span class="product-icon">' + icon(productIcons[item.category] || 'inventory', 25) + '</span>' +
    '<div class="product-title"><h3>' + esc(item.name) + '</h3><div>' + esc(item.category) +
    (item.sample ? '<span class="sample-label">サンプル</span>' : '') + '</div></div><a href="#product/' + id +
    '" class="icon-button detail-link" aria-label="' + esc(item.name) + 'の詳細・編集">' + icon('right', 18) + '</a></div>' +
    '<div class="stock-controls"><button type="button" class="stock-button" data-delta="-1" aria-label="' + esc(item.name) +
    'を1使用"' + (item.quantity === 0 ? ' disabled' : '') + '>' + icon('minus') + '</button>' +
    '<button type="button" class="stock-quantity" data-quantity aria-label="' + esc(item.name) + 'の在庫数を変更、現在 ' +
    number(item.quantity) + ' ' + esc(item.unit) + '"><strong>' + number(item.quantity) + '</strong><span>' + esc(item.unit) +
    '</span></button></div>' + days +
    '<div class="product-foot"><span class="status-pill ' + level + '"><i></i>' + levelText[level] + '</span>' +
    '<div class="thresholds"><span title="イエローライン"><i></i>黄 ' + (item.yellowEnabled ? number(item.yellowLine) : '無効') +
    '</span><span title="レッドライン"><i></i>赤 ' + (item.redEnabled ? number(item.redLine) : '無効') + '</span></div></div>' +
    purchaseActions + orderButtons + '</article>';
}

function preview(items) {
  if (!items.length) return '<div class="agenda-empty"><span class="agenda-glyph">' + icon('calendar', 22) +
    '</span><div><strong>今後の予定はありません</strong><p>買い物や通院の予定はカレンダーから追加できます。</p></div></div>';
  return '<div class="agenda-list">' + items.map(item => '<a class="agenda-row" href="#calendar/' + item.scheduledDate +
    '"><span class="schedule-glyph ' + item.category + '">' + icon(scheduleIcons[item.category]) + '</span><strong>' + esc(item.title) +
    '</strong><span>' + formatDay(item.scheduledDate) + (item.scheduledTime ? ' ' + esc(item.scheduledTime) : '') + '</span>' +
    icon('right', 16) + '</a>').join('') + '</div>';
}

export function renderInventory(app, data, ctx) {
  const day = today();
  const plans = upcoming(data.schedules);
  const purchases = new Map();
  const purchasedToday = new Set();
  for (const item of data.schedules) {
    if (item.category !== 'shopping' || !item.productId) continue;
    if (item.status === 'pending' && item.scheduledDate === day) purchases.set(item.productId, item);
    if (item.status === 'completed' && timestampDay(item.completedAt) === day) purchasedToday.add(item.productId);
  }
  const vet = plans.find(item => item.category === 'vet');
  const ordered = [...data.products].sort(productOrder);
  const categoryList = extra(extra(categories, data.settings.customCategories), data.products.map(item => item.category));
  if (filter && !categoryList.includes(filter)) filter = '';
  const matching = ordered.filter(item => !filter || item.category === filter);
  if (sorting === 'quantity') matching.sort((a, b) => a.quantity - b.quantity);
  if (sorting === 'name') matching.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  if (sorting === 'level') {
    const order = { red: 0, yellow: 1, green: 2 };
    matching.sort((a, b) => order[stockLevel(a)] - order[stockLevel(b)]);
  }

  app.innerHTML = '<section class="hero"><div class="hero-copy"><h1>在庫管理</h1><p>' +
    (data.settings.catName ? esc(data.settings.catName) + 'のお世話に必要なストックを、ひと目で。' : '猫との暮らしに必要なストックを、ひと目で。') +
    '</p></div>' + (data.settings.catImage ? '<img class="hero-profile" alt="" src="' + esc(data.settings.catImage) + '">' : illustration) +
    '</section><section class="summary-grid" aria-label="在庫と予定のサマリー">' +
    summaryCard('alert', 'red', '在庫不足', ordered.filter(item => stockLevel(item) === 'red').length, '品') +
    summaryCard('warning', 'yellow', '残りわずか', ordered.filter(item => stockLevel(item) === 'yellow').length, '品') +
    summaryCard('bag', 'shopping', '購入予定', plans.filter(item => item.category === 'shopping').length, '件', '#calendar') +
    summaryCard('heart', 'vet', '次回の通院', vet ? formatDay(vet.scheduledDate) : '予定なし', '', vet ? '#calendar/' + vet.scheduledDate : '#calendar') +
    '</section><section class="stock-section"><div class="section-head"><div class="section-title"><h2>在庫一覧</h2><span class="count">' + matching.length +
    ' 品</span></div><div class="toolbar"><label class="select-control">' + icon('filter', 16) +
    '<select aria-label="カテゴリで絞り込む"><option value="">すべてのカテゴリ</option>' + options(categoryList, filter) +
    '</select></label><label class="select-control">' + icon('sort', 16) +
    '<select aria-label="並び順" id="stock-sort"><option value="custom">登録順・手動順</option><option value="level">警告順</option><option value="quantity">在庫の少ない順</option><option value="name">名前順</option></select></label>' +
    '<button type="button" id="reorder" class="button secondary compact" aria-pressed="' + reorder + '">' + (reorder ? '並べ替えを終了' : '並べ替え') + '</button></div></div>' +
    (matching.length ? '<div class="product-grid">' + matching.map(item =>
      productCard(item, ordered, purchases.get(item.id), purchasedToday.has(item.id))).join('') + '</div>'
      : empty(filter ? 'このカテゴリに商品はありません。' : '登録されている商品はありません。')) +
    '<a href="#product/new" class="add-product">' + icon('plus', 21) + '商品を追加</a></section>' +
    '<section class="agenda-section"><div class="section-head"><h2>今後の予定</h2><a class="text-link" href="#calendar">すべての予定を見る' + icon('arrow', 17) +
    '</a></div>' + preview(plans.slice(0, 3)) + '</section>';

  const categorySelect = $('select', app);
  const sortSelect = $('#stock-sort', app);
  sortSelect.value = sorting;
  categorySelect.onchange = () => { filter = categorySelect.value; reorder = false; ctx.render(); $('select', app).focus(); };
  sortSelect.onchange = () => { sorting = sortSelect.value; reorder = false; ctx.render(); $('#stock-sort', app).focus(); };
  $('#reorder', app).onclick = () => {
    reorder = !reorder;
    if (reorder) { sorting = 'custom'; filter = ''; }
    ctx.render();
    $('#reorder', app).focus();
  };

  app.onclick = event => {
    const button = event.target.closest('button');
    const card = button?.closest('[data-product]');
    const product = card && data.products.find(item => item.id === card.dataset.product);
    if (!product) return;
    const id = product.id;
    if (button.hasAttribute('data-complete-purchase')) {
      if (day !== today()) ctx.render();
      else completeEvent(purchases.get(id), data.products, ctx, button);
    }
    if (button.hasAttribute('data-quantity')) quantityDialog(product, ctx, button);
    if (button.dataset.delta) {
      ctx.run(async () => {
        const result = await adjustStock(id, 'use', -1);
        if (!result.changed) return;
        await ctx.changed('在庫を更新しました。', button);
        ctx.warn(result);
      });
    }
    if (button.dataset.move) {
      ctx.run(async () => {
        await moveProduct(id, Number(button.dataset.move));
        await ctx.changed('並び順を更新しました。', button);
      });
    }
  };
}

function quantityDialog(product, ctx, opener) {
  const dialog = modal('在庫数を変更', '<p class="muted">' + esc(product.name) + ' / ' + esc(product.unit) + '</p><form>' +
    field('新しい在庫数', 'quantity', product.quantity, wholeNumerical + ' required autofocus') + area('メモ ' + optional, 'memo') +
    '<div class="modal-actions"><button type="button" class="button secondary" data-dismiss>キャンセル</button><button class="button primary" type="submit">保存する</button></div></form>');
  if (!dialog) return;
  submit($('form', dialog), async form => {
    const result = await adjustStock(product.id, 'manual', Number(form.get('quantity')), form.get('memo').trim());
    dialog.close();
    await ctx.changed(result.changed ? '在庫を更新しました。' : '', opener);
    ctx.warn(result);
  });
}

export function warningDialog(entry, schedules, ctx) {
  const { product, warning } = entry;
  const existing = pendingPurchase(schedules, product.id);
  const baseDay = today();
  const presets = [[0, '今日'], [1, '明日'], [3, '3日後'], [7, '1週間後']];
  const presetValues = presets.map(([days]) => addDays(baseDay, days));
  const initial = existing?.scheduledDate || baseDay;
  const custom = !presetValues.includes(initial);
  const title = warning === 'red' ? '在庫が不足しています' : '在庫が残りわずかです';
  const dialog = modal(title, '<div class="warning-product ' + warning + '">' + icon('warning', 26) + '<div><strong>' + esc(product.name) +
    '</strong><span>現在 ' + number(product.quantity) + ' ' + esc(product.unit) + '</span></div></div>' +
    '<p>' + (existing || warning === 'red' ? '購入予定を登録・変更しますか？' : '購入予定を登録しますか？') + '</p><form>' +
    '<fieldset class="date-choice"><legend>購入予定日</legend><div class="date-presets">' + presets.map(([, label], i) =>
      '<label><input type="radio" name="preset" value="' + presetValues[i] + '"' + (initial === presetValues[i] ? ' checked' : '') +
      '><span>' + label + '</span></label>').join('') + '<label><input type="radio" name="preset" value="custom"' + (custom ? ' checked' : '') +
    '><span>任意の日付</span></label></div></fieldset><div id="custom-date"' + (custom ? '' : ' hidden') + '>' +
    field('日付', 'date', initial, 'type="date" required') + '</div>' +
    '<details class="optional-details"' + (existing?.scheduledTime || existing?.notificationDateTime || existing?.purchaseQuantity !== null && existing?.purchaseQuantity !== undefined || existing?.memo ? ' open' : '') +
    '><summary>時刻・通知・数量・メモ</summary><div class="form-grid">' +
    field('購入予定時刻 ' + optional, 'time', existing?.scheduledTime, 'type="time"') +
    field('通知希望日時（日本時間） ' + optional, 'notification', existing?.notificationDateTime, 'type="datetime-local"') +
    field('購入予定数量（' + esc(product.unit) + '） ' + optional, 'purchase', existing?.purchaseQuantity, wholeNumerical) + '</div>' +
    area('メモ ' + optional, 'memo', existing?.memo) + '</details><div class="modal-actions">' +
    '<button type="button" class="button secondary" data-dismiss>今回は登録しない</button><button type="submit" class="button primary">' +
    (existing ? '購入予定を更新する' : '購入予定を登録する') + '</button></div></form>');
  if (!dialog) return;
  const form = $('form', dialog);
  const updateDateField = () => {
    const useCustom = form.elements.preset.value === 'custom';
    $('#custom-date', dialog).hidden = !useCustom;
    form.elements.date.disabled = !useCustom;
  };
  form.onchange = updateDateField;
  updateDateField();
  submit(form, async fields => {
    const choice = fields.get('preset');
    const scheduledDate = choice === 'custom' ? fields.get('date') : choice;
    const item = {
      ...(existing || newSchedule(scheduledDate)), title: existing?.title || (product.name + 'を購入').slice(0, 120),
      category: 'shopping', productId: product.id, scheduledDate,
      scheduledTime: fields.get('time'), notificationDateTime: fields.get('notification'),
      purchaseQuantity: nullableNumber(fields.get('purchase')), memo: fields.get('memo').trim()
    };
    await saveSchedule(item, Boolean(existing), true);
    dialog.close();
    await ctx.changed(existing ? '購入予定を更新しました。' : '購入予定を登録しました。');
  });
}

const productSelect = (label, key, value, choices) =>
  '<label class="field"><span>' + label + '</span><select name="' + key + '">' + options(choices, value) + '</select></label>';

export function renderProduct(app, data, ctx, id) {
  const editing = id !== 'new';
  const product = editing ? data.products.find(item => item.id === id) : newProduct();
  if (!product) {
    app.innerHTML = '<a class="text-link back-link" href="#inventory">' + icon('left') + '在庫に戻る</a>' + empty('商品が見つかりません。');
    return;
  }
  const allCategories = extra(extra(categories, data.settings.customCategories), [product.category]);
  const allUnits = extra(extra(units, data.settings.customUnits), [product.unit]);
  const dailyUnits = extra(allUnits, product.dailyConsumptionUnit ? [product.dailyConsumptionUnit] : []);
  const checked = value => value ? ' checked' : '';
  const url = safeUrl(product.productUrl);

  app.innerHTML = '<div class="content-narrow"><a class="text-link back-link" href="#inventory">' + icon('left', 18) +
    '在庫に戻る</a><div class="page-head"><h1>' + (editing ? '商品を編集' : '商品を登録') + '</h1>' +
    (product.sample ? '<span class="sample-label">サンプル</span>' : '') + '</div><form id="product-form" class="stack">' +
    '<section class="panel"><h2>基本情報</h2><div class="form-grid">' +
    field('商品名', 'name', product.name, 'required maxlength="120"') +
    productSelect('カテゴリ', 'category', product.category, allCategories) +
    field('現在の在庫数', 'quantity', product.quantity, wholeNumerical + ' required') +
    productSelect('単位', 'unit', product.unit, allUnits) +
    field('購入価格（円） ' + optional, 'price', product.price, numerical) +
    field('商品URL ' + optional, 'productUrl', product.productUrl, 'type="url" maxlength="2048" placeholder="https://"') +
    '</div><a class="text-link product-url"' + (url ? ' href="' + esc(url) + '"' : ' hidden') +
    ' target="_blank" rel="noopener noreferrer">商品ページを開く' + icon('arrow', 16) + '</a>' +
    area('メモ ' + optional, 'memo', product.memo) +
    '<p class="muted"><a class="text-link" href="#settings">設定</a>からカテゴリ・単位を追加できます。</p></section>' +
    '<section class="panel"><h2>在庫警告</h2><div class="form-grid">' +
    '<div class="threshold-setting yellow"><label class="check-row"><input type="checkbox" name="yellowEnabled"' + checked(product.yellowEnabled) +
    '>イエローラインを有効にする</label>' + field('イエローライン', 'yellowLine', product.yellowLine, numerical + ' required') + '</div>' +
    '<div class="threshold-setting red"><label class="check-row"><input type="checkbox" name="redEnabled"' + checked(product.redEnabled) +
    '>レッドラインを有効にする</label>' + field('レッドライン', 'redLine', product.redLine, numerical + ' required') + '</div></div></section>' +
    '<section class="panel" id="food-fields"><h2>食品情報</h2>' +
    area('原材料 ' + optional, 'ingredients', product.ingredients) + area('栄養成分 ' + optional, 'nutrition', product.nutrition) +
    '<div class="form-grid">' + field('賞味期限 ' + optional, 'expirationDate', product.expirationDate, 'type="date"') +
    field('メーカー名 ' + optional, 'manufacturer', product.manufacturer, 'maxlength="120"') +
    field('1日あたりの消費量 ' + optional, 'dailyConsumption', product.dailyConsumption, numerical) +
    productSelect('消費量の単位', 'dailyConsumptionUnit', product.dailyConsumptionUnit || product.unit, dailyUnits) +
    '</div><p id="supply-estimate" class="muted"></p>' + area('アレルギーに関するメモ ' + optional, 'allergyMemo', product.allergyMemo) +
    '</section><div class="form-actions">' +
    (editing ? '<button type="button" class="button danger-outline" id="delete-product">' + icon('trash', 17) + '商品を削除</button>' : '') +
    '<a class="button secondary" href="#inventory">キャンセル</a><button type="submit" class="button primary">保存する</button></div></form></div>';

  const form = $('#product-form', app);
  function updateFields() {
    const fields = form.elements;
    $('#food-fields', app).hidden = !foodCategory(fields.category.value);
    fields.yellowLine.readOnly = !fields.yellowEnabled.checked;
    fields.redLine.readOnly = !fields.redEnabled.checked;
    const validLines = !fields.yellowEnabled.checked || !fields.redEnabled.checked || Number(fields.redLine.value) < Number(fields.yellowLine.value);
    fields.redLine.setCustomValidity(validLines ? '' : 'レッドラインはイエローラインより小さくしてください。');
    const url = safeUrl(fields.productUrl.value.trim());
    const link = $('.product-url', app);
    link.hidden = !url;
    if (url) link.href = url;
    else link.removeAttribute('href');
    const daily = Number(fields.dailyConsumption.value);
    const current = Number(fields.quantity.value);
    $('#supply-estimate', app).textContent = daily > 0 && quantityNumber(daily) && quantityNumber(current) &&
      fields.unit.value === fields.dailyConsumptionUnit.value
      ? '現在の在庫は約 ' + number(Math.floor(current / daily * 10) / 10) + ' 日分です。' : '';
  }
  form.oninput = updateFields;
  updateFields();
  submit(form, async fields => {
    const saved = { ...product };
    for (const key of ['name', 'category', 'unit', 'productUrl', 'memo']) saved[key] = fields.get(key).trim();
    for (const key of ['quantity', 'yellowLine', 'redLine']) saved[key] = Number(fields.get(key));
    saved.yellowEnabled = fields.has('yellowEnabled');
    saved.redEnabled = fields.has('redEnabled');
    saved.price = nullableNumber(fields.get('price'));
    if (foodCategory(saved.category)) {
      for (const key of ['ingredients', 'nutrition', 'expirationDate', 'manufacturer', 'dailyConsumptionUnit', 'allergyMemo']) saved[key] = fields.get(key).trim();
      saved.dailyConsumption = nullableNumber(fields.get('dailyConsumption'));
    }
    const result = await saveProduct(saved, editing, product.quantity);
    ctx.go('#inventory');
    await ctx.changed(editing ? '商品を更新しました。' : '商品を登録しました。');
    ctx.warn(result);
  });
  const deletion = $('#delete-product', app);
  if (deletion) deletion.onclick = async () => {
    if (!await confirmAction('商品を削除しますか？', '「' + product.name + '」を削除します。商品の在庫履歴と予定は残ります。', '削除する')) return;
    ctx.run(async () => {
      await deleteProducts(product.id);
      ctx.go('#inventory');
      await ctx.changed('商品を削除しました。');
    });
  };
}
