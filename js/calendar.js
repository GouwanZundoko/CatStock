import {
  $, icon, esc, dateValid, today, addDays, dateObject, formatDay, number, empty, scheduleTypes, scheduleIcons,
  scheduleOrder, modal, confirmAction, submit, field, area, wholeNumerical, positiveWholeNumerical,
  optional, nullableNumber, now, notify
} from './utils.js';
import { newSchedule, saveSchedule, deleteSchedule, completeSchedule } from './db.js';
import { downloadCalendar } from './export.js';

let selected = '';
let visibleMonth = '';
const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

function monthOffset(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const next = new Date(0);
  next.setUTCFullYear(year, number - 1 + offset, 1);
  return next.toISOString().slice(0, 7);
}

function eventCard(item, products) {
  const id = esc(item.id);
  const product = products.find(product => product.id === item.productId);
  const quantity = item.appliedQuantity ?? item.purchaseQuantity;
  const purchase = quantity === null ? '' : (item.appliedQuantity == null ? '購入予定数量 ' : '購入した数量 ') +
    number(quantity) + (product ? ' ' + product.unit : '');
  const details = [
    item.hospitalName, item.consultation, item.nextVisitDate && '次回 ' + formatDay(item.nextVisitDate),
    item.vaccination && '予防接種：' + item.vaccination,
    item.notificationDateTime && '通知希望 ' + item.notificationDateTime.replace('T', ' '),
    product?.name, purchase, item.memo
  ].filter(Boolean);
  return '<article class="event-card ' + item.category + '" data-event="' + id + '"><div class="event-head"><span class="schedule-glyph ' + item.category + '">' +
    icon(scheduleIcons[item.category]) + '</span><div><div class="event-meta">' + scheduleTypes[item.category] + ' · ' +
    (item.scheduledTime ? esc(item.scheduledTime) : '終日') + '</div><h3>' + esc(item.title) + '</h3></div>' +
    (item.status === 'completed' ? '<span class="status-pill green"><i></i>完了</span>' : '') + '</div>' +
    (details.length ? '<p class="event-details">' + details.map(esc).join(' / ') + '</p>' : '') +
    (item.inventoryApplied ? '<p class="muted">在庫へ反映済み</p>' : '') + '<div class="event-actions">' +
    (item.status === 'pending' ? '<button type="button" class="button secondary compact" data-event-action="complete">' + icon('check', 16) + '完了</button>' : '') +
    '<button type="button" class="icon-button" data-event-action="edit" aria-label="' + esc(item.title) + 'を編集">' + icon('edit', 17) + '</button>' +
    '<button type="button" class="icon-button" data-event-action="export" aria-label="' + esc(item.title) + 'のICSを出力">' + icon('download', 17) + '</button>' +
    '<button type="button" class="icon-button" data-event-action="delete" aria-label="' + esc(item.title) + 'を削除">' + icon('trash', 17) + '</button></div></article>';
}

export function renderCalendar(app, data, ctx, requestedDay) {
  if (dateValid(requestedDay) && requestedDay !== selected) {
    selected = requestedDay;
    visibleMonth = selected.slice(0, 7);
  }
  selected ||= today();
  visibleMonth ||= selected.slice(0, 7);
  const [year, month] = visibleMonth.split('-');
  const first = visibleMonth + '-01';
  const start = addDays(first, -dateObject(first).getUTCDay());
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const grouped = new Map();
  for (const item of data.schedules) {
    if (!grouped.has(item.scheduledDate)) grouped.set(item.scheduledDate, []);
    grouped.get(item.scheduledDate).push(item);
  }
  const items = [...(grouped.get(selected) || [])].sort(scheduleOrder);

  app.innerHTML = '<div class="page-head"><h1>カレンダー</h1><button id="calendar-export" type="button" class="button secondary"' +
    (!data.schedules.length ? ' disabled' : '') + '>' + icon('download', 18) + 'ICS 出力</button></div>' +
    '<div class="calendar-layout"><section class="panel calendar-panel" aria-label="月間カレンダー"><div class="calendar-head"><h2>' +
    year + '年 ' + Number(month) + '月</h2><div><button type="button" class="button secondary compact" data-month="today">今日</button>' +
    '<button type="button" class="icon-button" data-month="-1" aria-label="前月">' + icon('left', 19) + '</button>' +
    '<button type="button" class="icon-button" data-month="1" aria-label="翌月">' + icon('right', 19) + '</button></div></div>' +
    '<div class="month-grid">' + weekdays.map(day => '<span class="weekday">' + day + '</span>').join('') + days.map(date => {
      const events = grouped.get(date) || [];
      const colors = [...new Set(events.map(item => item.category))];
      return '<button type="button" class="calendar-day' + (date.startsWith(visibleMonth) ? '' : ' outside') +
        (date === today() ? ' is-today' : '') + '" data-day="' + date + '" aria-pressed="' + (date === selected) + '" aria-label="' +
        formatDay(date) + (events.length ? '、予定 ' + events.length + ' 件' : '') + '"' +
        (date === today() ? ' aria-current="date"' : '') + '><span>' + Number(date.slice(8)) + '</span><span class="day-dots">' +
        colors.map(color => '<i class="' + color + '"></i>').join('') + '</span></button>';
    }).join('') + '</div><div class="calendar-legend">' + Object.entries(scheduleTypes).map(([key, label]) =>
      '<span><i class="' + key + '"></i>' + label + '</span>').join('') + '</div></section>' +
    '<section class="calendar-sidebar"><div class="section-head"><h2>' + formatDay(selected) +
    '</h2><button type="button" class="button primary compact" id="new-event">' + icon('plus', 18) + '予定を追加</button></div>' +
    (items.length ? '<div class="event-list">' + items.map(item => eventCard(item, data.products)).join('') + '</div>'
      : empty('この日の予定はありません。', 'calendar')) + '</section></div>';

  $('#calendar-export', app).onclick = () => calendarExportDialog(data.schedules);
  $('#new-event', app).onclick = () => eventDialog(newSchedule(selected), false, data.products, ctx);
  app.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.day) {
      selected = button.dataset.day;
      visibleMonth = selected.slice(0, 7);
      ctx.go('#calendar/' + selected);
      ctx.render();
      $('[data-day="' + selected + '"]', app)?.focus();
    } else if (button.dataset.month) {
      selected = button.dataset.month === 'today' ? today() : monthOffset(visibleMonth, Number(button.dataset.month)) + '-01';
      visibleMonth = selected.slice(0, 7);
      ctx.go('#calendar/' + selected);
      ctx.render();
      $('[data-month="' + button.dataset.month + '"]', app)?.focus();
    } else if (button.dataset.eventAction) {
      const item = items.find(item => item.id === button.closest('[data-event]').dataset.event);
      const action = button.dataset.eventAction;
      if (action === 'edit') eventDialog(item, true, data.products, ctx);
      if (action === 'export') downloadCalendar([item]);
      if (action === 'delete') removeEvent(item, ctx);
      if (action === 'complete') completeEvent(item, data.products, ctx);
    }
  };
}

function eventDialog(item, editing, products, ctx) {
  const fixed = item.status === 'completed';
  const canCorrectPurchase = fixed && item.inventoryApplied && item.appliedQuantity != null &&
    products.some(product => product.id === item.productId);
  const purchaseInput = canCorrectPurchase
    ? field('購入した数量', 'appliedQuantity', item.appliedQuantity, positiveWholeNumerical + ' required') +
      '<p class="muted">変更した分だけ、現在の在庫に反映されます。</p>'
    : field('購入予定数量 ' + optional, 'quantity', item.purchaseQuantity, wholeNumerical + (fixed ? ' readonly' : ''));
  const typeOptions = Object.entries(scheduleTypes).map(([key, label]) =>
    '<option value="' + key + '"' + (key === item.category ? ' selected' : '') + '>' + label + '</option>').join('');
  const productOptions = products.map(product => '<option value="' + esc(product.id) + '"' +
    (product.id === item.productId ? ' selected' : '') + '>' + esc(product.name) + '</option>').join('');
  const dialog = modal(editing ? '予定を編集' : '予定を追加', '<form><div class="form-grid">' +
    field('予定名', 'title', item.title, 'required maxlength="120" autofocus') +
    '<label class="field"><span>カテゴリ</span><select name="category"' + (fixed ? ' disabled' : '') + '>' + typeOptions + '</select></label>' +
    field('日付', 'date', item.scheduledDate, 'type="date" required') +
    field('時刻 ' + optional, 'time', item.scheduledTime, 'type="time"') +
    field('通知希望日時（日本時間） ' + optional, 'notification', item.notificationDateTime, 'type="datetime-local"') +
    '<label class="field"><span>完了状態</span><select name="status"' + (fixed ? ' disabled' : '') + '><option value="pending">未完了</option>' +
    '<option value="completed"' + (fixed ? ' selected' : '') + '>完了</option></select></label>' +
    '<label class="field"><span>対象商品 ' + optional + '</span><select name="product"' + (fixed ? ' disabled' : '') +
    '><option value="">選択なし</option>' + productOptions + '</select></label><div id="purchase-fields">' +
    purchaseInput + (fixed && item.inventoryApplied && item.appliedQuantity == null
      ? '<p class="muted">この予定には、反映した購入数量の記録がありません。</p>' : '') + '</div></div>' +
    '<div id="vet-fields"><div class="form-grid">' + field('病院名 ' + optional, 'hospitalName', item.hospitalName, 'maxlength="120"') +
    field('次回の通院予定 ' + optional, 'nextVisitDate', item.nextVisitDate, 'type="date"') + '</div>' +
    area('診察内容 ' + optional, 'consultation', item.consultation) + area('予防接種 ' + optional, 'vaccination', item.vaccination) + '</div>' +
    area('メモ ' + optional, 'memo', item.memo) + '<p class="muted">通知希望日時は ICS のアラームとして出力されます。</p>' +
    '<div class="modal-actions"><button type="button" class="button secondary" data-dismiss>キャンセル</button>' +
    '<button type="submit" class="button primary">保存する</button></div></form>');
  if (!dialog) return;
  const form = $('form', dialog);
  function toggle() {
    $('#purchase-fields', dialog).hidden = form.elements.category.value !== 'shopping';
    $('#vet-fields', dialog).hidden = form.elements.category.value !== 'vet';
  }
  form.onchange = toggle;
  toggle();
  submit(form, async fields => {
    const category = fields.get('category') || item.category;
    const requestComplete = !fixed && fields.get('status') === 'completed';
    const confirmPurchase = requestComplete && category === 'shopping';
    const actual = nullableNumber(fields.get('appliedQuantity'));
    const correction = canCorrectPurchase && actual !== item.appliedQuantity ? actual : undefined;
    const updated = {
      ...item, title: fields.get('title').trim(), category,
      scheduledDate: fields.get('date'), scheduledTime: fields.get('time'), notificationDateTime: fields.get('notification'),
      productId: fixed ? item.productId : fields.get('product') || null,
      purchaseQuantity: fixed ? item.purchaseQuantity : category === 'shopping' ? nullableNumber(fields.get('quantity')) : null,
      hospitalName: category === 'vet' ? fields.get('hospitalName').trim() : '',
      nextVisitDate: category === 'vet' ? fields.get('nextVisitDate') : '',
      consultation: category === 'vet' ? fields.get('consultation').trim() : '',
      vaccination: category === 'vet' ? fields.get('vaccination').trim() : '',
      memo: fields.get('memo').trim(), status: fixed || requestComplete && !confirmPurchase ? 'completed' : 'pending',
      completedAt: fixed ? item.completedAt : requestComplete && !confirmPurchase ? now() : null
    };
    const saved = await saveSchedule(updated, editing, false, correction);
    dialog.close();
    selected = saved.scheduledDate;
    visibleMonth = selected.slice(0, 7);
    ctx.go('#calendar/' + selected);
    await ctx.changed(correction === undefined ? '予定を保存しました。' : '購入数量を訂正し、在庫を更新しました。');
    if (confirmPurchase && saved.status !== 'completed') completeEvent(saved, products, ctx);
  });
}

async function removeEvent(item, ctx) {
  if (!await confirmAction('予定を削除しますか？', '「' + item.title + '」をカレンダーから削除します。', '削除する')) return;
  ctx.run(async () => {
    await deleteSchedule(item.id);
    await ctx.changed('予定を削除しました。');
  });
}

export function completeEvent(item, products, ctx, opener) {
  if (item.category !== 'shopping') {
    ctx.run(async () => {
      const completed = await completeSchedule(item.id, false);
      await ctx.changed(completed ? '予定を完了しました。' : 'この予定はすでに完了しています。');
    });
    return;
  }
  const product = products.find(product => product.id === item.productId);
  const dialog = modal('購入予定を完了', '<p><strong>' + esc(item.title) + '</strong></p><form>' +
    field('購入した数量' + (product ? '（' + esc(product.unit) + '）' : ''), 'quantity', item.purchaseQuantity, positiveWholeNumerical + ' required autofocus') +
    (!product ? '<p class="muted">対象商品を選ぶと在庫へ反映できます。</p>' : '') +
    '<div class="modal-actions"><button type="button" class="button secondary" data-dismiss>キャンセル</button>' +
    '<button type="submit" class="button secondary" value="skip" formnovalidate>在庫に反映せず完了する</button>' +
    '<button type="submit" class="button primary" value="apply"' + (!product ? ' disabled' : '') + '>在庫に反映する</button></div></form>');
  if (!dialog) return;
  submit($('form', dialog), async (fields, button) => {
    const apply = button?.value === 'apply';
    const completed = await completeSchedule(item.id, apply, Number(fields.get('quantity')));
    dialog.close();
    await ctx.changed(completed ? (apply ? '購入分を在庫に反映しました。' : '予定を完了しました。') : 'この予定はすでに完了しています。', opener);
  });
}

export function calendarExportDialog(schedules) {
  const sorted = [...schedules].sort(scheduleOrder);
  if (!sorted.length) return notify('出力する予定がありません。', true);
  const dialog = modal('Appleカレンダー用 ICS 出力', '<form><p>ファイルに含める予定を選択してください。</p>' +
    '<div class="export-choices">' + sorted.map(item =>
      '<label class="check-row"><input type="checkbox" name="event" value="' + esc(item.id) + '" checked><span><strong>' +
      esc(item.title) + '</strong><small>' + formatDay(item.scheduledDate) + (item.scheduledTime ? ' ' + esc(item.scheduledTime) : '') +
      '</small></span></label>').join('') + '</div><div class="modal-actions">' +
    '<button type="button" class="button secondary" data-dismiss>キャンセル</button><button type="submit" class="button primary">ICS を出力する</button></div></form>');
  if (!dialog) return;
  submit($('form', dialog), fields => {
    const selected = new Set(fields.getAll('event'));
    downloadCalendar(sorted.filter(item => selected.has(item.id)));
    dialog.close();
    notify('ICS ファイルを出力しました。');
  });
}
