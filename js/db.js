import {
  categories, units, scheduleTypes, operations, uid, now, quantityNumber, wholeQuantity, rounded, stockLevel,
  dateValid, timeValid, dateTimeValid, safeUrl, pendingPurchase, extra
} from './utils.js';

export const stores = ['products', 'schedules', 'histories', 'settings'];
const settingsId = 'app';
let database;
let cloudDatabase;

export function useCloudDatabase(adapter) {
  cloudDatabase = adapter;
}

function roundStoredQuantity(item, key) {
  const quantity = item[key];
  return quantity === null || Number.isInteger(quantity) ? item : { ...item, [key]: Math.round(quantity) };
}

export const defaults = () => ({
  id: settingsId, userName: '', catName: '', catImage: '', customCategories: [], customUnits: [], updatedAt: now()
});

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('neko-home', 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) {
        const db = request.result;
        for (const name of stores) db.createObjectStore(name, { keyPath: 'id' });
        const tx = request.transaction;
        tx.objectStore('settings').add(defaults());
        [
          ['猫のご飯', 6, '袋', 3, 1],
          ['猫砂', 3, '袋', 2, 1],
          ['爪とぎ', 2, '個', 1, 0]
        ].forEach(([name, quantity, unit, yellowLine, redLine], sortOrder) => {
          tx.objectStore('products').add({
            ...newProduct(), name, category: name, quantity, unit, yellowLine, redLine, sortOrder, sample: true
          });
        });
      } else if (event.oldVersion < 2) {
        for (const [store, key] of [['products', 'quantity'], ['schedules', 'purchaseQuantity']]) {
          const entries = request.transaction.objectStore(store).openCursor();
          entries.onsuccess = () => {
            const cursor = entries.result;
            if (!cursor) return;
            const item = cursor.value;
            const updated = roundStoredQuantity(item, key);
            if (updated !== item) cursor.update(updated);
            cursor.continue();
          };
        }
      }
    };
    request.onerror = () => reject(new Error('データベースを開けませんでした。'));
    request.onblocked = () => reject(new Error('別のタブで Neko Home を閉じてから再読み込みしてください。'));
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve();
    };
  });
}

const result = request => request instanceof Promise ? request : new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function transaction(names, mode, work) {
  const tx = database.transaction(names, mode);
  const objects = Object.fromEntries(names.map(name => [name, tx.objectStore(name)]));
  const completion = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('データの変更が取り消されました。'));
  });
  completion.catch(() => {});
  try {
    const value = await work(objects);
    await completion;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction has already ended. */ }
    if (error instanceof DOMException) throw new Error('データを保存または読み込みできませんでした。ブラウザの保存設定と空き容量を確認してください。');
    throw error;
  }
}
const write = (names, work) => cloudDatabase
  ? cloudDatabase.write(names, work)
  : transaction(names, 'readwrite', work);

export function snapshot() {
  return cloudDatabase ? cloudDatabase.snapshot() : localSnapshot();
}

export function localSnapshot() {
  return transaction(stores, 'readonly', async objects => {
    const [products, schedules, histories, settings] = await Promise.all([
      result(objects.products.getAll()), result(objects.schedules.getAll()),
      result(objects.histories.getAll()), result(objects.settings.get(settingsId))
    ]);
    return { products, schedules, histories, settings: settings || defaults() };
  });
}

export function newProduct() {
  return {
    id: uid(), name: '', category: categories[0], unit: units[0], quantity: 0, yellowLine: 3, redLine: 1,
    yellowEnabled: true, redEnabled: true, price: null, manufacturer: '', ingredients: '', nutrition: '',
    expirationDate: '', dailyConsumption: null, dailyConsumptionUnit: '', allergyMemo: '', productUrl: '',
    memo: '', sortOrder: 0, sample: false, createdAt: now(), updatedAt: now()
  };
}
export function newSchedule(date) {
  return {
    id: uid(), title: '', category: 'shopping', productId: null, scheduledDate: date, scheduledTime: '',
    notificationDateTime: '', purchaseQuantity: null, hospitalName: '', consultation: '', nextVisitDate: '',
    vaccination: '', memo: '', status: 'pending', completedAt: null, inventoryApplied: false, appliedQuantity: null,
    createdAt: now(), updatedAt: now()
  };
}

function assert(condition, message) { if (!condition) throw new Error(message); }
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const string = (value, max = 4000) => typeof value === 'string' && value.length <= max;
const name = value => string(value, 120) && value.trim().length > 0;
const idValid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value);
const stamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const nullableQuantity = value => value === null || quantityNumber(value);
const positiveWholeQuantity = value => wholeQuantity(value) && value > 0;
const stockQuantityError = '在庫数は 0 以上 10 億以下の整数で入力してください。';
const purchaseQuantityError = '購入した数量は 1 以上 10 億以下の整数で入力してください。';
const opt = (value, test) => value === '' || test(value);

export function validateProduct(item) {
  assert(record(item) && idValid(item.id) && name(item.name) && name(item.category) && name(item.unit), '商品名・カテゴリ・単位を確認してください。');
  assert(quantityNumber(item.quantity) && quantityNumber(item.yellowLine) && quantityNumber(item.redLine) &&
    nullableQuantity(item.price) && nullableQuantity(item.dailyConsumption), '在庫数・警告ラインなどの数値を確認してください。');
  assert(typeof item.yellowEnabled === 'boolean' && typeof item.redEnabled === 'boolean', '警告設定が無効です。');
  assert(!item.yellowEnabled || !item.redEnabled || item.redLine < item.yellowLine, 'レッドラインはイエローラインより小さくしてください。');
  assert(string(item.productUrl, 2048) && opt(item.productUrl, safeUrl), '商品URLには HTTP または HTTPS のURLを入力してください。');
  assert(['manufacturer', 'ingredients', 'nutrition', 'allergyMemo', 'memo'].every(key => string(item[key])) &&
    opt(item.dailyConsumptionUnit, name) && opt(item.expirationDate, dateValid), '食品情報またはメモを確認してください。');
  assert(Number.isSafeInteger(item.sortOrder) && item.sortOrder >= 0 && typeof item.sample === 'boolean' &&
    stamp(item.createdAt) && stamp(item.updatedAt), '商品データが無効です。');
}

export function validateSchedule(item) {
  assert(record(item) && idValid(item.id) && name(item.title) && Object.hasOwn(scheduleTypes, item.category), '予定名とカテゴリを確認してください。');
  assert(dateValid(item.scheduledDate) && opt(item.scheduledTime, timeValid) && opt(item.notificationDateTime, dateTimeValid) &&
    opt(item.nextVisitDate, dateValid), '予定の日付・時刻を確認してください。');
  assert((item.productId === null || idValid(item.productId)) && nullableQuantity(item.purchaseQuantity) &&
    ['hospitalName', 'consultation', 'vaccination', 'memo'].every(key => string(item[key])), '予定の詳細を確認してください。');
  const completionValid = item.status === 'pending'
    ? item.completedAt === null && item.inventoryApplied === false
    : item.status === 'completed' && stamp(item.completedAt) && typeof item.inventoryApplied === 'boolean';
  assert(completionValid && stamp(item.createdAt) && stamp(item.updatedAt), '予定の完了状態が無効です。');
  assert(item.appliedQuantity == null || item.inventoryApplied && item.category === 'shopping' &&
    positiveWholeQuantity(item.appliedQuantity), '在庫へ反映した数量が無効です。');
}

const imageValid = value => typeof value === 'string' && value.length <= 1500000 &&
  (value === '' || /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
function validateSettings(item) {
  assert(record(item) && item.id === settingsId && string(item.userName, 120) && string(item.catName, 120) &&
    imageValid(item.catImage) && stamp(item.updatedAt), 'ユーザー設定が無効です。');
  for (const key of ['customCategories', 'customUnits']) {
    assert(Array.isArray(item[key]) && item[key].length <= 300 && item[key].every(name) &&
      new Set(item[key]).size === item[key].length, '独自カテゴリまたは単位が無効です。');
  }
}

function validateHistory(item) {
  assert(record(item) && idValid(item.id) && idValid(item.productId) && name(item.productName) &&
    Object.hasOwn(operations, item.operationType) && quantityNumber(item.beforeQuantity) && quantityNumber(item.afterQuantity) &&
    item.changeQuantity === rounded(item.afterQuantity - item.beforeQuantity) && string(item.operatorName, 120) &&
    string(item.memo) && stamp(item.operatedAt), '在庫履歴が無効です。');
}

function recordChange(objects, product, quantity, operationType, operatorName, memo) {
  assert(wholeQuantity(quantity), stockQuantityError);
  if (product.quantity === quantity) return product;
  const updated = { ...product, quantity, updatedAt: now() };
  objects.products.put(updated);
  objects.histories.add({
    id: uid(), productId: product.id, productName: updated.name, operationType,
    beforeQuantity: product.quantity, afterQuantity: quantity, changeQuantity: rounded(quantity - product.quantity),
    operatorName, memo, operatedAt: updated.updatedAt
  });
  return updated;
}

const stockStores = ['products', 'histories', 'settings'];
export function adjustStock(id, operationType, value, memo = '') {
  assert(Number.isInteger(value), stockQuantityError);
  return write(stockStores, async objects => {
    const [product, settings] = await Promise.all([result(objects.products.get(id)), result(objects.settings.get(settingsId))]);
    assert(product, '商品が見つかりません。');
    const quantity = operationType === 'manual' ? value : Math.max(0, product.quantity + value);
    const updated = recordChange(objects, product, quantity, operationType, settings?.userName || '', memo);
    return stockResult(product, updated);
  });
}

function stockResult(before, updated) {
  const quantityChanged = before.quantity !== updated.quantity;
  const oldLevel = stockLevel({ ...updated, quantity: before.quantity });
  const level = stockLevel(updated);
  return { product: updated, changed: quantityChanged,
    warning: updated.quantity < before.quantity && level !== oldLevel && level !== 'green' ? level : '' };
}

export function saveProduct(item, editing, initialQuantity) {
  validateProduct(item);
  assert(wholeQuantity(item.quantity), stockQuantityError);
  return write(stockStores, async objects => {
    const [existing, settings, products] = await Promise.all([
      result(objects.products.get(item.id)), result(objects.settings.get(settingsId)), result(objects.products.getAll())
    ]);
    assert(editing ? existing : !existing, '商品が見つからないか、すでに登録されています。');
    const saved = { ...item, updatedAt: now() };
    if (!existing) {
      saved.sortOrder = Math.max(-1, ...products.map(product => product.sortOrder)) + 1;
      objects.products.add(saved);
      return { product: saved, changed: false, warning: '' };
    }
    saved.sortOrder = existing.sortOrder;
    saved.createdAt = existing.createdAt;
    if (saved.quantity === initialQuantity) saved.quantity = existing.quantity;
    if (saved.quantity !== existing.quantity) {
      recordChange(objects, { ...saved, quantity: existing.quantity }, saved.quantity, 'manual', settings?.userName || '', '');
    } else objects.products.put(saved);
    return stockResult(existing, saved);
  });
}

export const productOrder = (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
export function moveProduct(id, offset) {
  return write(['products'], async ({ products }) => {
    const items = (await result(products.getAll())).sort(productOrder);
    const index = items.findIndex(item => item.id === id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    items.forEach((item, sortOrder) => {
      if (item.sortOrder !== sortOrder) products.put({ ...item, sortOrder, updatedAt: now() });
    });
  });
}

export function deleteProducts(id, samplesOnly = false) {
  return write(['products', 'schedules', 'settings'], async ({ products, schedules, settings }) => {
    const [items, events, preferences] = await Promise.all([
      result(products.getAll()), result(schedules.getAll()), result(settings.get(settingsId))
    ]);
    const ids = new Set(items.filter(item => samplesOnly ? item.sample : item.id === id).map(item => item.id));
    ids.forEach(productId => products.delete(productId));
    events.filter(item => ids.has(item.productId)).forEach(item => schedules.put({ ...item, productId: null, updatedAt: now() }));
    if (ids.size) settings.put({ ...preferences, updatedAt: now() });
  });
}

export function saveSchedule(item, editing = false, fromWarning = false, purchaseCorrection = undefined) {
  validateSchedule(item);
  assert(item.purchaseQuantity === null || wholeQuantity(item.purchaseQuantity), '購入予定数量は 0 以上 10 億以下の整数で入力してください。');
  return write(stores, async objects => {
    const { products, schedules, settings } = objects;
    const [entries, product] = await Promise.all([
      result(schedules.getAll()), item.productId ? result(products.get(item.productId)) : null
    ]);
    assert(!item.productId || product, '対象商品が見つかりません。');
    const existing = entries.find(entry => entry.id === item.id);
    if (editing && !fromWarning) assert(existing, '予定が見つかりません。');
    const pending = item.category === 'shopping' && item.productId && item.status === 'pending'
      ? pendingPurchase(entries, item.productId) : null;
    if (fromWarning && editing && !pending) throw new Error('購入予定が変更されています。カレンダーで最新の予定を確認してください。');
    if (!fromWarning && pending) assert(pending.id === item.id, 'この商品の未完了の購入予定がすでにあります。既存の予定を編集してください。');
    const original = fromWarning ? pending : existing;
    const saved = {
      ...item, id: original?.id || item.id, createdAt: original?.createdAt || now(), updatedAt: now()
    };
    if (original?.status === 'completed') {
      Object.assign(saved, {
        status: original.status, inventoryApplied: original.inventoryApplied, completedAt: original.completedAt,
        category: original.category, productId: original.productId, purchaseQuantity: original.purchaseQuantity,
        appliedQuantity: original.appliedQuantity ?? null
      });
    }
    if (purchaseCorrection !== undefined) {
      assert(original?.status === 'completed' && original.inventoryApplied && original.productId &&
        product?.id === original.productId && original.appliedQuantity != null && original.appliedQuantity === item.appliedQuantity,
      '予定が変更されています。カレンダーで最新の内容を確認してください。');
      assert(positiveWholeQuantity(purchaseCorrection), purchaseQuantityError);
      const quantity = product.quantity + (purchaseCorrection - original.appliedQuantity);
      assert(quantity >= 0, '訂正すると現在の在庫数が 0 未満になります。購入数量または現在の在庫数を確認してください。');
      const preferences = await result(settings.get(settingsId));
      recordChange(objects, product, quantity, 'purchase', preferences?.userName || '', '購入数量の訂正：' + original.title);
      saved.appliedQuantity = purchaseCorrection;
    }
    schedules.put(saved);
    return saved;
  });
}

export function completeSchedule(id, apply, quantity) {
  return write([...stockStores, 'schedules'], async objects => {
    const item = await result(objects.schedules.get(id));
    assert(item, '予定が見つかりません。');
    if (item.status === 'completed') return false;
    if (apply) {
      assert(item.category === 'shopping' && item.productId && positiveWholeQuantity(quantity), purchaseQuantityError);
      const [product, settings] = await Promise.all([
        result(objects.products.get(item.productId)), result(objects.settings.get(settingsId))
      ]);
      assert(product, '対象商品が見つかりません。');
      recordChange(objects, product, product.quantity + quantity, 'purchase', settings?.userName || '', item.memo);
    }
    const stamp = now();
    objects.schedules.put({ ...item, status: 'completed', completedAt: stamp, inventoryApplied: apply,
      appliedQuantity: apply ? quantity : null, updatedAt: stamp });
    return true;
  });
}

export function deleteSchedule(id) {
  return write(['schedules', 'settings'], async ({ schedules, settings }) => {
    const preferences = await result(settings.get(settingsId));
    schedules.delete(id);
    settings.put({ ...preferences, updatedAt: now() });
  });
}

export function saveSettings(patch) {
  return write(['settings'], async ({ settings }) => {
    const previous = await result(settings.get(settingsId));
    const saved = { ...(previous || defaults()), ...patch, updatedAt: now() };
    validateSettings(saved);
    settings.put(saved);
  });
}

export function addCustom(kind, value) {
  return write(['settings'], async ({ settings }) => {
    const saved = await result(settings.get(settingsId));
    const base = kind === 'customCategories' ? categories : units;
    assert(name(value), '追加する名前を入力してください。');
    assert(!extra(base, saved[kind]).includes(value), '同じ名前がすでに登録されています。');
    saved[kind].push(value);
    saved.updatedAt = now();
    validateSettings(saved);
    settings.put(saved);
  });
}

export function validateBackup(data) {
  assert(record(data) && data.format === 'neko-home' && data.version === 1, 'Neko Home の対応するバックアップ形式（バージョン1）を選択してください。');
  assert(stamp(data.exportedAt) && stamp(data.updatedAt), 'バックアップの日時が無効です。');
  validateSettings(data.settings);
  for (const [key, validate] of [['products', validateProduct], ['schedules', validateSchedule], ['histories', validateHistory]]) {
    assert(Array.isArray(data[key]), 'バックアップに必要なデータがありません。');
    const seen = new Set();
    for (const item of data[key]) {
      validate(item);
      assert(!seen.has(item.id), 'バックアップに重複したデータがあります。');
      seen.add(item.id);
    }
  }
  const productIds = new Set(data.products.map(item => item.id));
  const pending = new Set();
  for (const item of data.schedules) {
    if (!item.productId) continue;
    assert(productIds.has(item.productId), '予定に関連づけられた商品が見つかりません。');
    if (item.category !== 'shopping' || item.status !== 'pending') continue;
    assert(!pending.has(item.productId), '同じ商品の未完了の購入予定が重複しています。');
    pending.add(item.productId);
  }
  return data;
}

export function replaceData(data, { firstImport = false } = {}) {
  const validated = data ? validateBackup(data) : null;
  const replace = objects => {
    for (const name of stores) objects[name].clear();
    objects.settings.put(validated?.settings || defaults());
    if (validated) {
      for (const item of validated.products) objects.products.add(roundStoredQuantity(item, 'quantity'));
      for (const item of validated.schedules) objects.schedules.add(roundStoredQuantity(item, 'purchaseQuantity'));
      for (const item of validated.histories) objects.histories.add(item);
    }
  };
  return firstImport ? cloudDatabase.write(stores, replace, { firstImport }) : write(stores, replace);
}
