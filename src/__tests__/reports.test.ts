import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSeedState } from '../data/seedData';
import { localReport, percent, reportDates, shiftDate, summarizeReport, type ReportFilter } from '../utils/reports';

const filter: ReportFilter = { anchor: '2026-12-16', period: 'day' };

function fixture() {
  const state = createInitialSeedState(new Date(2026, 11, 16, 15));
  const [parent, first, second] = state.courts;
  state.courts = [parent, first, second].map(c => ({ ...c, openHour: 8, closeHour: 12 }));
  state.closures = [];
  const booking = { ...state.bookings[0], date: filter.anchor };
  state.bookings = [
    { ...booking, id: '1', courtId: parent.id, hour: 8, status: 'completed' },
    { ...booking, id: '2', courtId: first.id, hour: 9, status: 'active' },
    { ...booking, id: '3', courtId: second.id, hour: 9, status: 'completed' },
    { ...booking, id: '4', courtId: second.id, hour: 10, status: 'no_show' },
    { ...booking, id: '5', courtId: second.id, hour: 11, status: 'cancelled' },
    { ...booking, id: '6', courtId: first.id, hour: 11, status: 'cancelled_by_closure' },
    { ...booking, id: '7', courtId: first.id, hour: 11, date: '2026-12-17', status: 'active' },
  ];
  return state;
}

test('US-15: Monday-based weeks span years, Sundays and daylight-saving changes', () => {
  assert.deepEqual(reportDates({ anchor: '2027-01-03', period: 'week' }), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  assert.equal(shiftDate('2026-03-29', 1), '2026-03-30');
  assert.equal(shiftDate('2026-10-26', -1), '2026-10-25');
});

test('US-15: weighted utilization, simultaneous bookings, peak times and no-show reversal', () => {
  const state = fixture();
  const days = reportDates(filter);
  const summary = summarizeReport(localReport(state, filter), state.courts, days);
  assert.deepEqual(summary.overall, { capacity: 8, occupied: 3, missed: 1 });
  assert.equal(percent(summary.overall), 37.5);
  assert.equal(summary.courtRows[0].capacity, 2);
  assert.equal(summary.courtRows[1].capacity, 3);
  assert.equal(summary.peaks[0].hour, 9);
  assert.equal(summary.peaks[0].occupied, 2);
  assert.equal(summary.hourly[10].missed, 1);
  state.bookings[3].status = 'completed';
  const reverted = summarizeReport(localReport(state, filter), state.courts, days);
  assert.equal(reverted.overall.missed, 0);
  assert.equal(reverted.overall.occupied, 4);
});

test('US-15: filters leave related-court conflicts intact, and weekly chart includes empty days', () => {
  const state = fixture();
  const week: ReportFilter = { ...filter, period: 'week', sport: 'kosarlabda', courtId: state.courts[1].id };
  const rows = localReport(state, week);
  assert.equal(rows.length, 7);
  const summary = summarizeReport(rows, state.courts, reportDates(week));
  assert.deepEqual(summary.overall, { capacity: 27, occupied: 2, missed: 0 });
  assert.equal(summary.byDay[0].occupied, 0);
  assert.equal(summary.byDay[2].capacity, 3);
  assert.equal(localReport(state, { ...week, sport: 'foci' }).length, 0);
});

test('US-15: closures prevent use of the full hall but not the unaffected sibling court', () => {
  const state = fixture();
  state.bookings = [];
  state.closures = [{ id: 'closed', courtId: state.courts[1].id, startDate: filter.anchor,
    endDate: filter.anchor, reason: 'Karbantartás', createdAt: '2026-12-01' }];
  const summary = summarizeReport(localReport(state, filter), state.courts, reportDates(filter));
  assert.deepEqual(summary.courtRows.map(row => row.capacity), [0, 0, 4]);
  assert.equal(percent(summary.courtRows[0]), null);
  assert.equal(percent(summary.overall), 0);
  assert.equal(summary.peaks.length, 0);
});
