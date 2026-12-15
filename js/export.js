import { now, today, scheduleOrder, scheduleTypes } from './utils.js';

function download(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function lastUpdate(data) {
  return [data.settings.updatedAt, ...data.products.map(item => item.updatedAt),
    ...data.schedules.map(item => item.updatedAt), ...data.histories.map(item => item.operatedAt)].sort().at(-1);
}

export function downloadBackup(data) {
  const payload = { format: 'neko-home', version: 1, exportedAt: now(), updatedAt: lastUpdate(data), ...data };
  download('neko-home-backup-' + today() + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
}

const icsText = text => text.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,')
  .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
const utc = date => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
const japanTime = (date, time) => utc(new Date(date + 'T' + time + ':00+09:00'));
const encoder = new TextEncoder();
function fold(line) {
  let result = '', bytes = 0;
  for (const character of line) {
    const width = encoder.encode(character).length;
    if (bytes + width > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += character;
    bytes += width;
  }
  return result;
}

export function calendarText(schedules) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Neko Home//Calendar//JA', 'CALSCALE:GREGORIAN'];
  for (const item of [...schedules].sort(scheduleOrder)) {
    lines.push('BEGIN:VEVENT', 'UID:' + item.id + '@neko-home', 'DTSTAMP:' + utc(new Date(item.updatedAt)));
    lines.push(item.scheduledTime
      ? 'DTSTART:' + japanTime(item.scheduledDate, item.scheduledTime)
      : 'DTSTART;VALUE=DATE:' + item.scheduledDate.replaceAll('-', ''));
    lines.push('SUMMARY:' + icsText(item.title), 'CATEGORIES:' + icsText(scheduleTypes[item.category]));
    if (item.hospitalName) lines.push('LOCATION:' + icsText(item.hospitalName));
    const details = [
      item.consultation && '診察内容：' + item.consultation,
      item.nextVisitDate && '次回の通院予定：' + item.nextVisitDate,
      item.vaccination && '予防接種：' + item.vaccination,
      item.purchaseQuantity !== null && '購入予定数量：' + item.purchaseQuantity,
      item.memo
    ].filter(Boolean).join('\n');
    if (details) lines.push('DESCRIPTION:' + icsText(details));
    if (item.notificationDateTime) {
      const [date, time] = item.notificationDateTime.split('T');
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(item.title),
        'TRIGGER;VALUE=DATE-TIME:' + japanTime(date, time), 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  return [...lines.map(fold), 'END:VCALENDAR', ''].join('\r\n');
}
export function downloadCalendar(items) {
  if (!items.length) throw new Error('出力する予定がありません。');
  const suffix = items.length === 1 ? items[0].scheduledDate : today();
  download('neko-home-' + suffix + '.ics', calendarText(items), 'text/calendar;charset=utf-8');
}
