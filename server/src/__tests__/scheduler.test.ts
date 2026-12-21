import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import {
  computeSchedule,
  SchedulableItem,
  SchedulerOptions,
  isMovieWeekday,
  isWeekendDay,
} from '../services/scheduler.service.js';

dayjs.extend(utc);

function makeItem(overrides: Partial<SchedulableItem> & { id: string; title: string }): SchedulableItem {
  return {
    tmdbId: Number(overrides.id.replace(/\D/g, '')) || 100,
    mediaType: 'movie',
    releaseDate: '2020-01-01',
    franchiseKey: null,
    franchiseName: null,
    franchiseOrder: null,
    parentSeriesId: null,
    seasonNumber: null,
    status: 'queued',
    priority: 'normal',
    addMode: 'auto',
    requestedDate: null,
    scheduledDate: null,
    scheduledEndDate: null,
    locked: false,
    queuePosition: 1,
    missedCount: 0,
    ...overrides,
  };
}

const baseOpts: SchedulerOptions = {
  today: '2026-01-05', // Monday
  excludedDays: [],
  autoReschedule: true,
  paused: false,
  franchiseReleaseMode: 'released_first',
};

function getAssignmentMap(result: ReturnType<typeof computeSchedule>) {
  return new Map(result.assignments.map((a) => [a.id, a]));
}

describe('WATCHFLOW Intelligent Scheduling Engine', () => {
  it('allocates movies strictly to Mon–Thu and TV seasons strictly to Fri–Sun (3-day blocks)', () => {
    const items: SchedulableItem[] = [
      makeItem({ id: 'm1', title: 'Movie A', queuePosition: 1 }),
      makeItem({ id: 'm2', title: 'Movie B', queuePosition: 2 }),
      makeItem({ id: 'm3', title: 'Movie C', queuePosition: 3 }),
      makeItem({ id: 'm4', title: 'Movie D', queuePosition: 4 }),
      makeItem({ id: 'm5', title: 'Movie E', queuePosition: 5 }),
      makeItem({
        id: 't1',
        title: 'Breaking Bad S1',
        mediaType: 'tv_season',
        parentSeriesId: 1396,
        seasonNumber: 1,
        queuePosition: 1,
      }),
      makeItem({
        id: 't2',
        title: 'Breaking Bad S2',
        mediaType: 'tv_season',
        parentSeriesId: 1396,
        seasonNumber: 2,
        queuePosition: 2,
      }),
    ];

    const res = computeSchedule(items, baseOpts);
    const map = getAssignmentMap(res);

    // Mon(Jan 5) - Thu(Jan 8), then skip Fri-Sun, next Mon(Jan 12)
    expect(map.get('m1')?.scheduledDate).toBe('2026-01-05');
    expect(map.get('m2')?.scheduledDate).toBe('2026-01-06');
    expect(map.get('m3')?.scheduledDate).toBe('2026-01-07');
    expect(map.get('m4')?.scheduledDate).toBe('2026-01-08');
    expect(map.get('m5')?.scheduledDate).toBe('2026-01-12');

    for (const id of ['m1', 'm2', 'm3', 'm4', 'm5']) {
      expect(isMovieWeekday(map.get(id)!.scheduledDate!)).toBe(true);
    }

    // TV seasons occupy Fri–Sun on consecutive weekends
    expect(map.get('t1')?.scheduledDate).toBe('2026-01-09');
    expect(map.get('t1')?.scheduledEndDate).toBe('2026-01-11');
    expect(map.get('t2')?.scheduledDate).toBe('2026-01-16');
    expect(map.get('t2')?.scheduledEndDate).toBe('2026-01-18');

    // Daily schedule must reflect all 3 weekend days per season
    const weekendEntries = res.dailySchedule.filter((d) => d.scheduleType === 'tv_season');
    expect(weekendEntries.length).toBe(6);
    expect(weekendEntries.every((d) => isWeekendDay(d.date))).toBe(true);
  });

  it('STRICT RULE: schedules entire 8-movie franchise consecutively across weeks with zero unrelated movies inserted', () => {
    const harryPotter = Array.from({ length: 8 }, (_, idx) =>
      makeItem({
        id: `hp${idx + 1}`,
        title: `Harry Potter ${idx + 1}`,
        franchiseKey: 'collection:1241',
        franchiseName: 'Harry Potter',
        franchiseOrder: idx + 1,
        releaseDate: `200${idx + 1}-11-01`,
        queuePosition: 100 - idx, // intentionally scrambled queuePosition!
      })
    );

    const unrelated = [
      makeItem({ id: 'u1', title: 'Inception', queuePosition: 1 }),
      makeItem({ id: 'u2', title: 'Interstellar', queuePosition: 200 }),
    ];

    const res = computeSchedule([...harryPotter, ...unrelated], baseOpts);
    const map = getAssignmentMap(res);

    // Inception is queuePosition 1 (Mon Jan 5). Then Harry Potter block gets queuePosition 93 -> must be strictly consecutive!
    const hpDates = harryPotter.map((m) => map.get(m.id)!.scheduledDate!);
    expect(hpDates).toEqual([
      '2026-01-06', // Tue
      '2026-01-07', // Wed
      '2026-01-08', // Thu
      '2026-01-12', // next Mon
      '2026-01-13', // Tue
      '2026-01-14', // Wed
      '2026-01-15', // Thu
      '2026-01-19', // next Mon
    ]);

    // Verify zero unrelated movies fall between HP1 and HP8
    const firstHp = hpDates[0];
    const lastHp = hpDates[hpDates.length - 1];
    for (const u of unrelated) {
      const ud = map.get(u.id)!.scheduledDate!;
      expect(ud < firstHp || ud > lastHp).toBe(true);
    }
  });

  it('keeps multiple franchises strictly atomic and separate', () => {
    const lotr = [1, 2, 3].map((n) =>
      makeItem({
        id: `lotr${n}`,
        title: `LOTR ${n}`,
        franchiseKey: 'universe:lotr',
        franchiseOrder: n,
        queuePosition: n === 1 ? 10 : 50,
      })
    );
    const wick = [1, 2, 3].map((n) =>
      makeItem({
        id: `jw${n}`,
        title: `John Wick ${n}`,
        franchiseKey: 'collection:404609',
        franchiseOrder: n,
        queuePosition: 20 + n,
      })
    );

    const res = computeSchedule([...lotr, ...wick], baseOpts);
    const map = getAssignmentMap(res);

    // LOTR gets Mon-Wed (Jan 5,6,7); John Wick gets Thu Jan 8, Mon Jan 12, Tue Jan 13
    expect(lotr.map((i) => map.get(i.id)!.scheduledDate)).toEqual([
      '2026-01-05',
      '2026-01-06',
      '2026-01-07',
    ]);
    expect(wick.map((i) => map.get(i.id)!.scheduledDate)).toEqual([
      '2026-01-08',
      '2026-01-12',
      '2026-01-13',
    ]);
  });

  it('missed-day auto-rescheduling shifts missed franchise movie and subsequent franchise movies together', () => {
    // Today is Tuesday 2026-01-06. HP1 was scheduled Monday 2026-01-05 (missed!).
    const items: SchedulableItem[] = [
      makeItem({
        id: 'hp1',
        title: 'HP 1',
        franchiseKey: 'hp',
        franchiseOrder: 1,
        status: 'scheduled',
        scheduledDate: '2026-01-05',
        queuePosition: 10,
      }),
      makeItem({
        id: 'hp2',
        title: 'HP 2',
        franchiseKey: 'hp',
        franchiseOrder: 2,
        status: 'scheduled',
        scheduledDate: '2026-01-06',
        queuePosition: 11,
      }),
      makeItem({
        id: 'solo',
        title: 'Standalone Movie',
        status: 'scheduled',
        scheduledDate: '2026-01-07',
        queuePosition: 5, // earlier queuePosition, but HP has a missed item!
      }),
    ];

    const res = computeSchedule(items, { ...baseOpts, today: '2026-01-06' });
    const map = getAssignmentMap(res);

    expect(res.stats.missedDetectedCount).toBe(1);
    expect(map.get('hp1')?.missedCount).toBe(1);
    expect(map.get('hp1')?.scheduledDate).toBe('2026-01-06');
    expect(map.get('hp2')?.scheduledDate).toBe('2026-01-07');
    expect(map.get('solo')?.scheduledDate).toBe('2026-01-08');
  });

  it('never breaks franchise block around a locked movie date', () => {
    const items: SchedulableItem[] = [
      makeItem({
        id: 'locked1',
        title: 'Locked Anniversary Movie',
        locked: true,
        status: 'scheduled',
        scheduledDate: '2026-01-06', // Tuesday locked!
        queuePosition: 1,
      }),
      makeItem({ id: 'fr1', title: 'Trilogy 1', franchiseKey: 'tri', franchiseOrder: 1, queuePosition: 2 }),
      makeItem({ id: 'fr2', title: 'Trilogy 2', franchiseKey: 'tri', franchiseOrder: 2, queuePosition: 3 }),
      makeItem({ id: 'fr3', title: 'Trilogy 3', franchiseKey: 'tri', franchiseOrder: 3, queuePosition: 4 }),
    ];

    const res = computeSchedule(items, baseOpts);
    const map = getAssignmentMap(res);

    // Locked movie must stay on Tue Jan 6
    expect(map.get('locked1')?.scheduledDate).toBe('2026-01-06');
    // Trilogy MUST NOT split across Tue Jan 6 — it moves cleanly to Wed, Thu, next Mon!
    expect(map.get('fr1')?.scheduledDate).toBe('2026-01-07');
    expect(map.get('fr2')?.scheduledDate).toBe('2026-01-08');
    expect(map.get('fr3')?.scheduledDate).toBe('2026-01-12');
  });

  it('supports franchiseReleaseMode = "released_first" vs "wait_for_release"', () => {
    const items: SchedulableItem[] = [
      makeItem({
        id: 'd1',
        title: 'Dune 1',
        franchiseKey: 'dune',
        franchiseOrder: 1,
        releaseDate: '2021-10-22',
        queuePosition: 1,
      }),
      makeItem({
        id: 'd2',
        title: 'Dune 2',
        franchiseKey: 'dune',
        franchiseOrder: 2,
        releaseDate: '2024-03-01',
        queuePosition: 2,
      }),
      makeItem({
        id: 'd3',
        title: 'Dune Messiah',
        franchiseKey: 'dune',
        franchiseOrder: 3,
        releaseDate: '2026-12-18', // Friday — unreleased!
        queuePosition: 3,
      }),
    ];

    // Mode 1: released_first
    const resFirst = computeSchedule(items, { ...baseOpts, franchiseReleaseMode: 'released_first' });
    const mapFirst = getAssignmentMap(resFirst);
    expect(mapFirst.get('d1')?.scheduledDate).toBe('2026-01-05');
    expect(mapFirst.get('d2')?.scheduledDate).toBe('2026-01-06');
    expect(mapFirst.get('d3')?.status).toBe('waiting_release');
    expect(mapFirst.get('d3')!.scheduledDate! >= '2026-12-18').toBe(true);
    expect(isMovieWeekday(mapFirst.get('d3')!.scheduledDate!)).toBe(true);

    // Mode 2: wait_for_release — entire remaining sequence held unbroken until sequel release
    const resWait = computeSchedule(items, { ...baseOpts, franchiseReleaseMode: 'wait_for_release' });
    const mapWait = getAssignmentMap(resWait);
    expect(mapWait.get('d1')?.status).toBe('waiting_release');
    expect(mapWait.get('d1')?.scheduledDate).toBe('2026-12-21'); // Mon after Fri Dec 18
    expect(mapWait.get('d2')?.scheduledDate).toBe('2026-12-22'); // Tue
    expect(mapWait.get('d3')?.scheduledDate).toBe('2026-12-23'); // Wed
  });

  it('never overwrites watched items and preserves TV series consecutive weekends', () => {
    const items: SchedulableItem[] = [
      makeItem({
        id: 'w1',
        title: 'Already Watched',
        status: 'watched',
        scheduledDate: '2025-12-01',
      }),
      makeItem({ id: 'bb1', title: 'BB S1', mediaType: 'tv_season', parentSeriesId: 1396, seasonNumber: 1, queuePosition: 1 }),
      makeItem({ id: 'bb2', title: 'BB S2', mediaType: 'tv_season', parentSeriesId: 1396, seasonNumber: 2, queuePosition: 50 }),
      makeItem({ id: 'st1', title: 'ST S1', mediaType: 'tv_season', parentSeriesId: 66732, seasonNumber: 1, queuePosition: 10 }),
      makeItem({ id: 'st2', title: 'ST S2', mediaType: 'tv_season', parentSeriesId: 66732, seasonNumber: 2, queuePosition: 11 }),
    ];

    const res = computeSchedule(items, baseOpts);
    const map = getAssignmentMap(res);

    expect(map.get('w1')?.scheduledDate).toBe('2025-12-01');
    expect(map.get('w1')?.status).toBe('watched');

    // Breaking Bad S1 & S2 occupy consecutive weekends (Jan 9 & Jan 16)
    expect(map.get('bb1')?.scheduledDate).toBe('2026-01-09');
    expect(map.get('bb2')?.scheduledDate).toBe('2026-01-16');
    // Stranger Things S1 & S2 occupy consecutive weekends (Jan 23 & Jan 30)
    expect(map.get('st1')?.scheduledDate).toBe('2026-01-23');
    expect(map.get('st2')?.scheduledDate).toBe('2026-01-30');
  });

  it('respects excluded days and paused scheduling flag', () => {
    const items = [
      makeItem({ id: 'm1', title: 'M1', queuePosition: 1 }),
      makeItem({ id: 'm2', title: 'M2', queuePosition: 2 }),
      makeItem({ id: 'm3', title: 'M3', queuePosition: 3 }),
    ];

    // Exclude Wednesday (3)
    const resEx = computeSchedule(items, { ...baseOpts, excludedDays: [3] });
    const mapEx = getAssignmentMap(resEx);
    expect(mapEx.get('m1')?.scheduledDate).toBe('2026-01-05'); // Mon
    expect(mapEx.get('m2')?.scheduledDate).toBe('2026-01-06'); // Tue
    expect(mapEx.get('m3')?.scheduledDate).toBe('2026-01-08'); // Thu (skips Wed!)

    // Paused keeps existing state untouched
    const pausedItems = [
      makeItem({ id: 'p1', title: 'P1', status: 'scheduled', scheduledDate: '2026-01-01' }),
    ];
    const resPaused = computeSchedule(pausedItems, { ...baseOpts, paused: true });
    expect(resPaused.assignments[0].scheduledDate).toBe('2026-01-01');
  });

  it('handles 50-item mixed watchlist deterministically with zero collisions and zero loops', () => {
    const items: SchedulableItem[] = [];
    for (let i = 1; i <= 35; i++) {
      const fr = i <= 6 ? 'frA' : i >= 20 && i <= 24 ? 'frB' : null;
      items.push(
        makeItem({
          id: `mov${i}`,
          title: `Movie ${i}`,
          franchiseKey: fr,
          franchiseOrder: fr ? i : null,
          queuePosition: i,
        })
      );
    }
    for (let s = 1; s <= 15; s++) {
      items.push(
        makeItem({
          id: `tv${s}`,
          title: `Show Season ${s}`,
          mediaType: 'tv_season',
          parentSeriesId: Math.ceil(s / 3),
          seasonNumber: ((s - 1) % 3) + 1,
          queuePosition: s,
        })
      );
    }

    const res = computeSchedule(items, baseOpts);
    expect(res.assignments.length).toBe(50);

    // Zero duplicate dates for movies; zero duplicate Fridays for TV seasons
    const movieDates = new Set<string>();
    const tvFridays = new Set<string>();
    for (const a of res.assignments) {
      expect(a.scheduledDate).not.toBeNull();
      const orig = items.find((i) => i.id === a.id)!;
      if (orig.mediaType === 'movie') {
        expect(isMovieWeekday(a.scheduledDate!)).toBe(true);
        expect(movieDates.has(a.scheduledDate!)).toBe(false);
        movieDates.add(a.scheduledDate!);
      } else {
        expect(dayjs.utc(a.scheduledDate!).day()).toBe(5);
        expect(tvFridays.has(a.scheduledDate!)).toBe(false);
        tvFridays.add(a.scheduledDate!);
      }
    }
  });
});
