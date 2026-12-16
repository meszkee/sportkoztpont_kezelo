import type { Court, PalyapontPersistedState, SportType } from '@/types/domain';
import { getRelatedCourtIds, isDateWithinRange, toDateKey } from './bookingRules';

export type ReportPeriod = 'day' | 'week';

export interface ReportFilter {
  period: ReportPeriod;
  anchor: string;
  sport?: SportType;
  courtId?: string;
}

export interface ReportDay {
  court_id: string;
  day: string;
  capacity: number;
  occupied_hours: number[];
  missed_hours: number[];
}

export function shiftDate(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  return toDateKey(new Date(year, month - 1, day + days, 12));
}

export function reportDates({ anchor, period }: ReportFilter): string[] {
  if (period === 'day') return [anchor];
  const dayOfWeek = new Date(anchor + 'T12:00:00').getDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDate(anchor, i - daysSinceMonday));
}

export function localReport(
  { courts, bookings, closures }: Pick<PalyapontPersistedState, 'courts' | 'bookings' | 'closures'>,
  filter: ReportFilter,
): ReportDay[] {
  const dates = reportDates(filter);
  const selected = courts.filter(c =>
    (!filter.sport || c.sport === filter.sport) && (!filter.courtId || c.id === filter.courtId)
  );
  const rows: ReportDay[] = [];
  for (const day of dates) {
    const scheduled = bookings.filter(b => b.date === day &&
      (b.status === 'active' || b.status === 'completed' || b.status === 'no_show'));
    const closed = closures.filter(c => isDateWithinRange(day, c.startDate, c.endDate));
    for (const court of selected) {
      const { parentCourt, childCourts } = getRelatedCourtIds(court, courts);
      const related = new Set(childCourts.map(child => child.id));
      if (parentCourt) related.add(parentCourt.id);
      const unavailable = closed.some(c => c.courtId === court.id || related.has(c.courtId));
      const blocked = new Set(scheduled.filter(b => related.has(b.courtId)).map(b => b.hour));
      const occupied = new Set<number>();
      const missed = new Set<number>();
      const capacity = new Set<number>();
      if (!unavailable) {
        for (let hour = court.openHour; hour < court.closeHour; hour++) {
          if (!blocked.has(hour)) capacity.add(hour);
        }
      }
      // Preserve historical reservations when opening hours or closures change later.
      for (const booking of scheduled) {
        if (booking.courtId !== court.id) continue;
        capacity.add(booking.hour);
        if (booking.status === 'no_show') missed.add(booking.hour);
        else occupied.add(booking.hour);
      }
      rows.push({
        court_id: court.id, day, capacity: capacity.size,
        occupied_hours: [...occupied], missed_hours: [...missed],
      });
    }
  }
  return rows;
}

interface Totals {
  occupied: number;
  capacity: number;
  missed: number;
}

export function percent({ occupied, capacity }: Totals): number | null {
  return capacity ? Math.round(1000 * occupied / capacity) / 10 : null;
}

export function summarizeReport(rows: ReportDay[], courts: Court[], dates: string[]) {
  const byCourt = new Map<string, Totals>();
  const overall = { occupied: 0, capacity: 0, missed: 0 };
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, occupied: 0, missed: 0 }));
  const byDay = dates.map(day => ({ day, occupied: 0, missed: 0, capacity: 0 }));
  for (const row of rows) {
    const day = byDay.find(item => item.day === row.day);
    if (!day) continue;
    const court = byCourt.get(row.court_id) ?? { occupied: 0, capacity: 0, missed: 0 };
    byCourt.set(row.court_id, court);
    for (const entry of [court, day, overall]) {
      entry.capacity += row.capacity;
      entry.occupied += row.occupied_hours.length;
      entry.missed += row.missed_hours.length;
    }
    for (const hour of row.occupied_hours) hourly[hour].occupied++;
    for (const hour of row.missed_hours) hourly[hour].missed++;
  }
  const courtRows = courts.flatMap(court => {
    const totals = byCourt.get(court.id);
    return totals ? [{ ...totals, id: court.id, name: court.name }] : [];
  });
  const peaks = hourly.filter(h => h.occupied > 0)
    .sort((a, b) => b.occupied - a.occupied || a.hour - b.hour);
  return { overall, courtRows, hourly, byDay, peaks };
}
