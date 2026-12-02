const WEEKDAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const MONTHS = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

export const pad2 = (n: number) => String(n).padStart(2, '0');

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Rövid napnév nagy kezdőbetűvel, pl. „Sze”. */
export function shortWeekday(date: Date): string {
  return capitalize(WEEKDAYS[date.getDay()].slice(0, 3));
}

/** „Ma, szerda” • „Holnap, csütörtök” • „Tegnap, kedd” • „Szerda, dec. 9.” */
export function formatDayLabel(dateKey: string, now = new Date()): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((date.getTime() - today.getTime()) / 86400000);
  const weekday = WEEKDAYS[date.getDay()];
  if (diff === 0) return `Ma, ${weekday}`;
  if (diff === 1) return `Holnap, ${weekday}`;
  if (diff === -1) return `Tegnap, ${weekday}`;
  return `${capitalize(weekday)}, ${MONTHS[date.getMonth()]} ${date.getDate()}.`;
}

/** „1 ó 52 p múlva” • „3 nap múlva” • „Most zajlik” */
export function formatCountdown(start: Date, now = new Date()): string {
  const mins = Math.round((start.getTime() - now.getTime()) / 60000);
  if (mins <= 0) return 'Most zajlik';
  if (mins < 60) return `${mins} p múlva`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} ó ${m} p múlva` : `${h} ó múlva`;
  }
  return `${Math.round(mins / (24 * 60))} nap múlva`;
}
