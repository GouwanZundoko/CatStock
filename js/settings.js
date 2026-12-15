import { $, esc, icon, field, optional, notify, submit, confirmAction, formatStamp } from './utils.js';
import { saveSettings, addCustom, validateBackup, replaceData, deleteProducts, snapshot } from './db.js';
import { downloadBackup, lastUpdate } from './export.js';
import { calendarExportDialog } from './calendar.js';

async function resizedPhoto(file) {
  if (file.size > 20000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('20 MB 以下の JPEG・PNG・WebP 画像を選択してください。');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 512 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#f5ede2';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch { throw new Error('プロフィール画像を読み込めませんでした。'); }
  finally { URL.revokeObjectURL(url); }
}

export function renderSettings(app, data, ctx) {
  const settings = data.settings;
  const dataLocation = ctx.localMode ? 'この端末' : '同期中のアカウント';
  const tags = items => items.length ? '<div class="custom-tags">' + items.map(item => '<span>' + esc(item) + '</span>').join('') + '</div>' : '';
  const sampleCount = data.products.filter(item => item.sample).length;
  app.innerHTML = '<div class="page-head"><h1>設定</h1></div><div class="settings-layout"><div class="stack">' +
    '<section class="panel"><h2>プロフィール</h2><form id="profile-form"><div class="profile-row"><span class="profile-avatar">' +
    (settings.catImage ? '<img src="' + esc(settings.catImage) + '" alt="猫のプロフィール画像">' : icon('cat', 34)) + '</span>' +
    '<div><label class="field"><span>猫のプロフィール画像 ' + optional + '</span>' +
    '<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>' +
    (settings.catImage ? '<label class="check-row"><input type="checkbox" name="removePhoto">画像を削除する</label>' : '') + '</div></div>' +
    '<div class="form-grid">' + field('ユーザー名', 'userName', settings.userName, 'maxlength="120"') +
    field('猫の名前', 'catName', settings.catName, 'maxlength="120"') +
    '</div><button type="submit" class="button primary">プロフィールを保存</button></form></section>' +
    '<section class="panel"><h2>カテゴリ・単位</h2><form id="custom-category" class="inline-form">' +
    field('独自カテゴリ', 'value', '', 'maxlength="120" required placeholder="カテゴリ名"') +
    '<button type="submit" class="button secondary">追加</button></form>' + tags(settings.customCategories) +
    '<form id="custom-unit" class="inline-form">' + field('独自単位', 'value', '', 'maxlength="120" required placeholder="単位名"') +
    '<button type="submit" class="button secondary">追加</button></form>' + tags(settings.customUnits) + '</section></div><div class="stack">' +
    '<section class="panel"><h2>データ管理</h2><p>' +
    (ctx.localMode ? 'データはこのブラウザに保存されます。' : '同じアカウントでログインした端末にデータを同期します。同期データの編集にはインターネット接続が必要です。') +
    '</p>' + (ctx.localMode
      ? '<a class="button secondary" href="?">ログイン画面を開く</a>'
      : '<button type="button" class="button secondary" id="logout">ログアウト</button>') +
    '<p class="updated-at">' + icon('clock', 17) + '最終更新 ' + esc(formatStamp(lastUpdate(data))) + '</p>' +
    '<div class="settings-actions"><button type="button" class="button primary" id="json-export">' + icon('download', 18) +
    'JSON バックアップを保存</button><button type="button" class="button secondary" id="json-import">JSON から復元</button>' +
    '<input type="file" id="json-file" accept=".json,application/json" hidden></div>' +
    '<p class="muted">復元すると、' + dataLocation + 'のデータが上書きされます。</p>' +
    (sampleCount ? '<button type="button" class="button danger-outline" id="delete-samples">サンプル商品を削除（' + sampleCount + ' 品）</button>' : '') +
    '<button type="button" class="button danger-outline" id="delete-all">' + icon('trash', 17) + '全データを削除</button></section>' +
    '<section class="panel"><h2>Appleカレンダー連携</h2><button type="button" class="button secondary" id="settings-ics"' +
    (!data.schedules.length ? ' disabled' : '') + '>' + icon('download', 18) + 'ICS を出力</button>' +
    '<ol class="instructions"><li>ICS ファイルを出力します。</li><li>Mac のカレンダーで「ファイル」→「読み込む」を選び、ICS ファイルと追加先のカレンダーを指定します。</li>' +
    '<li>家族で共有する場合は、家族に編集権限を付与した iCloud カレンダーを追加先に選びます。同じ iCloud アカウントの iPhone にも予定が表示されます。</li></ol>' +
    '<p class="muted">通知希望日時は ICS に含まれます。取り込み後は Appleカレンダーで通知設定を確認してください。</p>' +
    '<p class="help-links"><a class="text-link" href="https://support.apple.com/ja-jp/guide/calendar/icl1023/mac" target="_blank" rel="noopener noreferrer">Apple の読み込み手順' +
    icon('arrow', 16) + '</a><a class="text-link" href="https://support.apple.com/ja-jp/guide/iphone/iph7613c4fb/ios" target="_blank" rel="noopener noreferrer">iCloud カレンダーの共有' +
    icon('arrow', 16) + '</a></p></section></div></div>';

  submit($('#profile-form', app), async form => {
    const patch = { userName: form.get('userName').trim(), catName: form.get('catName').trim() };
    const file = form.get('photo');
    if (form.has('removePhoto')) patch.catImage = '';
    if (file?.size) patch.catImage = await resizedPhoto(file);
    await saveSettings(patch);
    await ctx.changed('プロフィールを保存しました。');
  });
  for (const [id, kind] of [['custom-category', 'customCategories'], ['custom-unit', 'customUnits']]) {
    submit($('#' + id, app), async fields => {
      await addCustom(kind, fields.get('value').trim());
      await ctx.changed('追加しました。');
      $('#' + id + ' input', app)?.focus();
    });
  }

  $('#json-export', app).onclick = () => ctx.run(async () => {
    downloadBackup(ctx.localMode || navigator.onLine ? await snapshot() : data);
    notify('バックアップを出力しました。');
  });
  $('#settings-ics', app).onclick = () => calendarExportDialog(data.schedules);
  const input = $('#json-file', app);
  $('#json-import', app).onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let imported;
    try {
      imported = validateBackup(JSON.parse(await file.text()));
    } catch (error) {
      notify(error instanceof SyntaxError ? 'JSON ファイルを読み込めませんでした。' : error.message, true);
      return;
    }
    if (!await confirmAction('バックアップから復元しますか？',
      '更新日時 ' + formatStamp(imported.updatedAt) + ' のバックアップで、' + dataLocation + 'のデータをすべて上書きします。', '上書きして復元')) return;
    ctx.run(async () => {
      await replaceData(imported);
      await ctx.changed('バックアップを復元しました。');
    });
  };
  const samples = $('#delete-samples', app);
  if (samples) samples.onclick = async () => {
    if (!await confirmAction('サンプル商品を削除しますか？', 'サンプル商品をまとめて削除します。商品の在庫履歴と予定は残ります。', '削除する')) return;
    ctx.run(async () => {
      await deleteProducts(null, true);
      await ctx.changed('サンプル商品を削除しました。');
    });
  };
  $('#delete-all', app).onclick = async () => {
    if (!await confirmAction('全データを削除しますか？', dataLocation + 'の商品・予定・履歴・設定がすべて削除されます。復元には事前のバックアップが必要です。', 'すべて削除する')) return;
    ctx.run(async () => {
      await replaceData(null);
      await ctx.changed('すべてのデータを削除しました。');
    });
  };
  if (!ctx.localMode) $('#logout', app).onclick = () => ctx.run(ctx.logout);
}
