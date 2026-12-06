import type { Task } from '../types';

const icsText = (value: string) => value
  .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');

const utcStamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const dayStamp = (date: Date) => utcStamp(date).slice(0, 8);

function foldLine(line: string) {
  const encoder = new TextEncoder();
  let output = '';
  let length = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (length + bytes > 75) {
      output += '\r\n ';
      length = 1;
    }
    output += character;
    length += bytes;
  }
  return output;
}

export function taskCalendarFile(tasks: Task[], now = new Date()) {
  const events = tasks.flatMap(task => {
    const date = task.scheduledDate || task.dueDate;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const calendarDay = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(+calendarDay) || date.replace(/-/g, '') !== dayStamp(calendarDay)) return [];
    const time = task.scheduledTime?.slice(0, 5);
    const dateLines = ['DTSTART;VALUE=DATE:' + dayStamp(calendarDay),
      'DTEND;VALUE=DATE:' + dayStamp(new Date(+calendarDay + 86400000))];
    if (time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      const start = new Date(date + 'T' + time);
      if (!Number.isFinite(+start)) return [];
      dateLines.splice(0, 2, 'DTSTART:' + utcStamp(start), 'DTEND:' + utcStamp(new Date(+start + 30 * 60000)));
    }
    return ['BEGIN:VEVENT', 'UID:' + icsText(task.id) + '@couples2do',
      'DTSTAMP:' + utcStamp(now), ...dateLines, 'SUMMARY:' + icsText(task.title), 'END:VEVENT'];
  });
  return events.length
    ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Couples2Do//Tasks//EN', ...events, 'END:VCALENDAR', '']
      .map(foldLine).join('\r\n')
    : '';
}

export function taskEmailBody(tasks: Task[], message: string) {
  const rows = tasks.map(task => {
    const date = task.scheduledDate || task.dueDate;
    const timing = [date, date && task.scheduledTime].filter(Boolean).join(' ');
    return '- ' + task.title.replace(/\s+/g, ' ').trim() + (timing ? ' (' + timing + ')' : '');
  });
  return [message.trim(), rows.join('\n')].filter(Boolean).join('\n\n');
}

export function taskEmailLink(recipient: string, body: string) {
  if (!/^[^\s@,<>?&#%;]+@[^\s@,<>?&#%;]+\.[^\s@,<>?&#%;]+$/.test(recipient)) return '';
  return 'mailto:' + encodeURIComponent(recipient).replace('%40', '@') +
    '?subject=' + encodeURIComponent('Our Couples2Do tasks') + '&body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n'));
}
