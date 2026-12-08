export type SectionKey = 'calls' | 'sms' | 'contacts';

export interface BackupRecord {
  id: string;
  section: SectionKey;
  date: string; // "yyyy-MM-dd HH:mm:ss" for sms/calls, "" for contacts
  kind: string; // واردة | صادرة | فائتة | مرفوضة | مرسلة | ""
  a: string; // sms: sender/number, calls: number, contacts: name
  b: string; // sms: body, calls: cached name, contacts: number
  c: string; // calls: duration e.g. "125ث"
}

export interface PermissionsState {
  sms: boolean;
  calls: boolean;
  contacts: boolean;
}

export interface PendingUpdate {
  id: string;
  epoch: number;
  section: SectionKey;
  line: string;
  ts: number;
}

export function formatStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function cleanField(x: string): string {
  return x.replace(/\r/g, ' ').replace(/\n/g, ' ').replace(/ \| /g, ' / ').trim();
}

export function recordToLine(r: BackupRecord): string {
  if (r.section === 'sms') {
    return `${r.date} | ${r.kind} | ${cleanField(r.a)} | ${cleanField(r.b)}`;
  }
  if (r.section === 'calls') {
    return `${r.date} | ${r.kind} | ${cleanField(r.a)} | ${cleanField(r.b)} | ${r.c}`;
  }
  return `${cleanField(r.a)} | ${cleanField(r.b)}`;
}

export function buildTxtContent(records: BackupRecord[], section: SectionKey): string {
  const filtered = records.filter((r) => r.section === section);
  if (filtered.length === 0) return '';
  const ordered =
    section === 'contacts'
      ? [...filtered].sort((x, y) => x.a.localeCompare(y.a, 'ar'))
      : [...filtered].sort((x, y) => x.date.localeCompare(y.date));
  return ordered.map(recordToLine).join('\n') + '\n';
}

export function parseRecordsForUi(records: BackupRecord[], section: SectionKey): BackupRecord[] {
  const filtered = records.filter((r) => r.section === section);
  if (section === 'contacts') {
    return [...filtered].sort((x, y) => x.a.toLowerCase().localeCompare(y.a.toLowerCase(), 'ar'));
  }
  return [...filtered].sort((x, y) => y.date.localeCompare(x.date));
}

export function dayLabel(key: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const yestDate = new Date(now.getTime() - 86_400_000);
  const yest = `${yestDate.getFullYear()}-${pad(yestDate.getMonth() + 1)}-${pad(yestDate.getDate())}`;
  if (key === today) return `اليوم  •  ${key}`;
  if (key === yest) return `أمس  •  ${key}`;
  return key;
}

export function timeOf(date: string): string {
  return date.length >= 19 ? date.substring(11, 19) : '';
}

export function durText(s: string): string {
  const n = Number(s.replace(/ث$/, '').trim());
  if (Number.isNaN(n)) return s;
  return n < 60 ? `${n} ث` : `${Math.floor(n / 60)} د ${n % 60} ث`;
}

export function kindColor(k: string): string {
  switch (k) {
    case 'واردة':
      return '#16A34A';
    case 'صادرة':
    case 'مرسلة':
      return '#2563EB';
    case 'فائتة':
      return '#DC2626';
    case 'مرفوضة':
      return '#EA580C';
    default:
      return '#6B7280';
  }
}
