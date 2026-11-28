import { ParsedLmsEvent } from '../types/assignment';

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // RFC 5545: newline followed by single space or tab is a line continuation
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded.split('\n');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(rawValue: string): string | null {
  const val = rawValue.trim();
  if (!val) return null;

  // Format: YYYYMMDDTHHMMSSZ (UTC)
  const utcMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(val);
  if (utcMatch) {
    const [, y, m, d, hh, mm, ss] = utcMatch;
    return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))).toISOString();
  }

  // Format: YYYYMMDDTHHMMSS (local time, treat as JST / local browser or Asia/Tokyo)
  const localMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/.exec(val);
  if (localMatch) {
    const [, y, m, d, hh, mm, ss] = localMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)).toISOString();
  }

  // Format: YYYYMMDD (all-day date -> default 23:59)
  const dateOnlyMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 0).toISOString();
  }

  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function classifyAndCleanSummary(summary: string): {
  cleanTitle: string;
  eventKind: ParsedLmsEvent['eventKind'];
} {
  const trimmed = summary.trim();
  if (/の受験可能期間の開始$/.test(trimmed) || /開始日時$/.test(trimmed)) {
    return {
      cleanTitle: trimmed.replace(/\s*の受験可能期間の開始$/, '').trim(),
      eventKind: 'open',
    };
  }

  if (/^「(.+)」の提出期限$/.test(trimmed)) {
    const inner = trimmed.replace(/^「(.+)」の提出期限$/, '$1').trim();
    return { cleanTitle: inner, eventKind: 'deadline' };
  }

  if (/の提出期限$/.test(trimmed)) {
    return {
      cleanTitle: trimmed.replace(/\s*の提出期限$/, '').trim(),
      eventKind: 'deadline',
    };
  }

  if (/の受験可能期間の終了$/.test(trimmed)) {
    return {
      cleanTitle: trimmed.replace(/\s*の受験可能期間の終了$/, '').trim(),
      eventKind: 'deadline',
    };
  }

  if (/(提出|課題|レポート|テスト|〆切|締切|期限|quiz|assignment|due)/i.test(trimmed)) {
    return { cleanTitle: trimmed, eventKind: 'deadline' };
  }

  return { cleanTitle: trimmed, eventKind: 'other' };
}

export function parseIcsEvents(icsText: string): ParsedLmsEvent[] {
  if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) {
    throw new Error('有効なiCalendar (.ics) 形式のデータではありません。');
  }

  const lines = unfoldIcsLines(icsText);
  const events: ParsedLmsEvent[] = [];

  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }

    if (trimmed === 'END:VEVENT') {
      inEvent = false;
      const uid = current.UID || `ics-${events.length}-${current.SUMMARY || 'event'}`;
      const rawSummary = unescapeIcsText(current.SUMMARY || '無題の課題');
      const { cleanTitle, eventKind } = classifyAndCleanSummary(rawSummary);
      const description = unescapeIcsText(current.DESCRIPTION || '');
      const course = unescapeIcsText(current.CATEGORIES || '') || 'Moodle LMS';
      const dueAt =
        parseIcsDateTime(current.DTEND || '') ||
        parseIcsDateTime(current.DTSTART || '');

      if (dueAt && cleanTitle) {
        events.push({
          uid,
          title: cleanTitle,
          rawSummary,
          course,
          description: description.slice(0, 1200),
          dueAt,
          eventKind,
        });
      }
      current = {};
      continue;
    }

    if (!inEvent) continue;

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;
    const rawKey = line.slice(0, colonIndex);
    const propName = rawKey.split(';')[0].toUpperCase().trim();
    const value = line.slice(colonIndex + 1);
    current[propName] = value;
  }

  return events;
}
