import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import mongoose from 'mongoose';
import { WatchlistItem, IWatchlistItem, WatchPriority, WatchStatus, AddMode } from '../models/WatchlistItem.js';
import { Schedule } from '../models/Schedule.js';
import { User, FranchiseReleaseMode } from '../models/User.js';

dayjs.extend(utc);
dayjs.extend(timezone);

const MAX_SEARCH_ITERATIONS = 3650; // ~10 years safety bound prevents infinite loops
const PRIORITY_RANK: Record<WatchPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export interface SchedulableItem {
  id: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv_season';
  title: string;
  releaseDate: string | null; // YYYY-MM-DD
  franchiseKey: string | null;
  franchiseName: string | null;
  franchiseOrder: number | null;
  parentSeriesId: number | null;
  seasonNumber: number | null;
  status: WatchStatus;
  priority: WatchPriority;
  addMode: AddMode;
  requestedDate: string | null;
  scheduledDate: string | null;
  scheduledEndDate: string | null;
  locked: boolean;
  queuePosition: number;
  missedCount: number;
}

export interface SchedulerOptions {
  today: string; // YYYY-MM-DD in user's local timezone
  startDate?: string | null; // YYYY-MM-DD preferred start date
  excludedDays: number[]; // 0=Sun..6=Sat
  autoReschedule: boolean;
  paused: boolean;
  franchiseReleaseMode: FranchiseReleaseMode;
  lockedDates?: string[]; // Additional manually locked calendar dates
}

export interface ScheduledAssignment {
  id: string;
  scheduledDate: string | null;
  scheduledEndDate: string | null;
  status: WatchStatus;
  missedCount: number;
  wasRescheduled: boolean;
}

export interface ScheduleResult {
  assignments: ScheduledAssignment[];
  dailySchedule: Array<{
    date: string;
    itemIds: string[];
    scheduleType: 'movie' | 'tv_season';
    locked: boolean;
  }>;
  stats: {
    rescheduledCount: number;
    missedDetectedCount: number;
    franchiseBlocksScheduled: number;
    tvSeriesScheduled: number;
    waitingReleaseCount: number;
  };
}

// ---------- Date Helpers (timezone-free YYYY-MM-DD arithmetic via UTC) ----------

function parseDate(dateStr: string): dayjs.Dayjs {
  return dayjs.utc(dateStr, 'YYYY-MM-DD');
}

function fmt(d: dayjs.Dayjs): string {
  return d.format('YYYY-MM-DD');
}

export function getLocalToday(tz = 'UTC'): string {
  try {
    return dayjs().tz(tz).format('YYYY-MM-DD');
  } catch {
    return dayjs.utc().format('YYYY-MM-DD');
  }
}

export function isMovieWeekday(dateStr: string): boolean {
  const dow = parseDate(dateStr).day();
  return dow >= 1 && dow <= 4; // Mon(1), Tue(2), Wed(3), Thu(4)
}

export function isWeekendDay(dateStr: string): boolean {
  const dow = parseDate(dateStr).day();
  return dow === 5 || dow === 6 || dow === 0; // Fri(5), Sat(6), Sun(0)
}

function isValidMovieDay(dateStr: string, excludedSet: Set<number>): boolean {
  const dow = parseDate(dateStr).day();
  return dow >= 1 && dow <= 4 && !excludedSet.has(dow);
}

function isValidWeekendStart(fridayStr: string, excludedSet: Set<number>): boolean {
  const fri = parseDate(fridayStr);
  if (fri.day() !== 5) return false;
  const sat = fri.add(1, 'day');
  const sun = fri.add(2, 'day');
  // Valid if at least one weekend day isn't excluded
  return !excludedSet.has(5) || !excludedSet.has(sat.day()) || !excludedSet.has(sun.day());
}

/** Returns the Friday on or after `dateStr` (YYYY-MM-DD). */
export function nextFridayOnOrAfter(dateStr: string): string {
  const d = parseDate(dateStr);
  const dow = d.day();
  const offset = (5 - dow + 7) % 7;
  return fmt(d.add(offset, 'day'));
}

/** Returns the Friday of the weekend containing `dateStr` (if Fri–Sun), else next Friday. */
export function fridayOfWeekend(dateStr: string): string {
  const d = parseDate(dateStr);
  const dow = d.day();
  if (dow === 5) return fmt(d);
  if (dow === 6) return fmt(d.subtract(1, 'day'));
  if (dow === 0) return fmt(d.subtract(2, 'day'));
  return fmt(d.add(5 - dow, 'day'));
}

function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

/**
 * Finds `count` STRICTLY CONSECUTIVE valid Mon–Thu movie slots starting >= `earliestDate`.
 * "Strictly consecutive" means NO other movie (locked or previously scheduled) may exist
 * between any two movies of this sequence. The sequence naturally bridges TV weekends
 * (Fri–Sun) and excluded weekdays without breaking continuity.
 */
function findConsecutiveMovieSlots(
  count: number,
  earliestDate: string,
  excludedSet: Set<number>,
  occupiedMovieDates: Set<string>,
  lockedCalendarDates: Set<string>
): string[] {
  if (count <= 0) return [];
  // Ensure at least one weekday Mon–Thu isn't excluded
  const anyMovieDayAllowed = [1, 2, 3, 4].some((d) => !excludedSet.has(d));
  if (!anyMovieDayAllowed) return [];

  let cursor = parseDate(earliestDate);
  let attempts = 0;

  while (attempts < MAX_SEARCH_ITERATIONS) {
    attempts++;
    const candidateStart = fmt(cursor);
    if (!isValidMovieDay(candidateStart, excludedSet) || occupiedMovieDates.has(candidateStart) || lockedCalendarDates.has(candidateStart)) {
      cursor = cursor.add(1, 'day');
      continue;
    }

    // Attempt to gather `count` consecutive valid movie days starting at candidateStart
    const slots: string[] = [candidateStart];
    let probe = cursor.add(1, 'day');
    let collidedAt: dayjs.Dayjs | null = null;
    let probeSteps = 0;

    while (slots.length < count && probeSteps < MAX_SEARCH_ITERATIONS) {
      probeSteps++;
      const pStr = fmt(probe);
      if (isValidMovieDay(pStr, excludedSet)) {
        if (occupiedMovieDates.has(pStr) || lockedCalendarDates.has(pStr)) {
          collidedAt = probe;
          break;
        }
        slots.push(pStr);
      }
      probe = probe.add(1, 'day');
    }

    if (!collidedAt && slots.length === count) {
      return slots;
    }

    // Jump right past the colliding slot so we never loop or stall
    cursor = collidedAt ? collidedAt.add(1, 'day') : cursor.add(1, 'day');
  }

  return [];
}

/**
 * Finds `count` strictly consecutive available TV weekends (Fri–Sun).
 * Returns an array of Friday YYYY-MM-DD strings.
 */
function findConsecutiveWeekends(
  count: number,
  earliestDate: string,
  excludedSet: Set<number>,
  occupiedFridays: Set<string>,
  lockedCalendarDates: Set<string>
): string[] {
  if (count <= 0) return [];
  const anyWeekendDayAllowed = [5, 6, 0].some((d) => !excludedSet.has(d));
  if (!anyWeekendDayAllowed) return [];

  let friCursor = parseDate(nextFridayOnOrAfter(earliestDate));
  let attempts = 0;

  const isWeekendFree = (fri: dayjs.Dayjs): boolean => {
    const fStr = fmt(fri);
    const sStr = fmt(fri.add(1, 'day'));
    const uStr = fmt(fri.add(2, 'day'));
    if (!isValidWeekendStart(fStr, excludedSet)) return false;
    if (occupiedFridays.has(fStr)) return false;
    if (lockedCalendarDates.has(fStr) || lockedCalendarDates.has(sStr) || lockedCalendarDates.has(uStr)) {
      return false;
    }
    return true;
  };

  while (attempts < MAX_SEARCH_ITERATIONS / 7) {
    attempts++;
    if (!isWeekendFree(friCursor)) {
      friCursor = friCursor.add(7, 'day');
      continue;
    }

    const fridays: string[] = [fmt(friCursor)];
    let probe = friCursor.add(7, 'day');
    let collidedAt: dayjs.Dayjs | null = null;
    let probeSteps = 0;

    while (fridays.length < count && probeSteps < MAX_SEARCH_ITERATIONS / 7) {
      probeSteps++;
      const pStr = fmt(probe);
      if (isValidWeekendStart(pStr, excludedSet)) {
        if (!isWeekendFree(probe)) {
          collidedAt = probe;
          break;
        }
        fridays.push(pStr);
      }
      probe = probe.add(7, 'day');
    }

    if (!collidedAt && fridays.length === count) {
      return fridays;
    }

    friCursor = collidedAt ? collidedAt.add(7, 'day') : friCursor.add(7, 'day');
  }

  return [];
}

function isUnreleased(releaseDate: string | null, today: string): boolean {
  return Boolean(releaseDate && releaseDate > today);
}

function sortFranchiseMovies(items: SchedulableItem[]): SchedulableItem[] {
  return [...items].sort((a, b) => {
    const oa = a.franchiseOrder ?? Number.MAX_SAFE_INTEGER;
    const ob = b.franchiseOrder ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    const ra = a.releaseDate || '9999-12-31';
    const rb = b.releaseDate || '9999-12-31';
    if (ra !== rb) return ra.localeCompare(rb);
    if (a.queuePosition !== b.queuePosition) return a.queuePosition - b.queuePosition;
    return a.title.localeCompare(b.title);
  });
}

function sortSeasons(items: SchedulableItem[]): SchedulableItem[] {
  return [...items].sort((a, b) => {
    const sa = a.seasonNumber ?? 1;
    const sb = b.seasonNumber ?? 1;
    if (sa !== sb) return sa - sb;
    const ra = a.releaseDate || '9999-12-31';
    const rb = b.releaseDate || '9999-12-31';
    return ra.localeCompare(rb);
  });
}

function blockPriorityRank(items: SchedulableItem[]): number {
  return Math.min(...items.map((i) => PRIORITY_RANK[i.priority]));
}

function blockQueuePos(items: SchedulableItem[]): number {
  return Math.min(...items.map((i) => i.queuePosition));
}

// ---------- Core Pure Scheduling Engine ----------

export function computeSchedule(
  items: SchedulableItem[],
  options: SchedulerOptions
): ScheduleResult {
  const { today, excludedDays, autoReschedule, paused, franchiseReleaseMode } = options;
  const baseStart = options.startDate && options.startDate > today ? options.startDate : today;
  const excludedSet = new Set(excludedDays);
  const lockedCalendarDates = new Set(options.lockedDates || []);

  const assignmentsMap = new Map<string, ScheduledAssignment>();
  const occupiedMovieDates = new Set<string>();
  const occupiedFridays = new Set<string>();

  let rescheduledCount = 0;
  let missedDetectedCount = 0;
  let waitingReleaseCount = 0;

  // Seed default assignment keeping original state
  for (const item of items) {
    assignmentsMap.set(item.id, {
      id: item.id,
      scheduledDate: item.scheduledDate,
      scheduledEndDate: item.scheduledEndDate,
      status: item.status,
      missedCount: item.missedCount,
      wasRescheduled: false,
    });
  }

  // If paused, preserve all existing dates and return materialized schedule
  if (paused) {
    return finalizeSchedule(items, assignmentsMap, {
      rescheduledCount: 0,
      missedDetectedCount: 0,
      franchiseBlocksScheduled: 0,
      tvSeriesScheduled: 0,
      waitingReleaseCount: items.filter((i) => i.status === 'waiting_release').length,
    });
  }

  // Track active unlocked movies & TV seasons; reserve locked items first
  const activeMovies: SchedulableItem[] = [];
  const activeSeasons: SchedulableItem[] = [];

  for (const item of items) {
    if (item.status === 'watched') {
      continue;
    }

    if (item.locked && item.scheduledDate) {
      if (item.mediaType === 'movie') {
        occupiedMovieDates.add(item.scheduledDate);
      } else {
        occupiedFridays.add(fridayOfWeekend(item.scheduledDate));
      }
      continue;
    }

    // Detect missed items when auto-rescheduling is enabled
    const isPastMovie =
      item.mediaType === 'movie' &&
      item.scheduledDate !== null &&
      item.scheduledDate < today &&
      item.status === 'scheduled';
    const isPastSeason =
      item.mediaType === 'tv_season' &&
      (item.scheduledEndDate || item.scheduledDate) !== null &&
      (item.scheduledEndDate || item.scheduledDate)! < today &&
      item.status === 'scheduled';

    const effectiveMissed = item.status === 'missed' || (autoReschedule && (isPastMovie || isPastSeason));
    if (effectiveMissed && item.status !== 'missed') {
      missedDetectedCount++;
      const prev = assignmentsMap.get(item.id)!;
      prev.missedCount += 1;
      prev.status = 'missed';
    }

    if (item.mediaType === 'movie') {
      activeMovies.push(item);
    } else {
      activeSeasons.push(item);
    }
  }

  // Determine which items are flagged as missed so franchise/series cascade works
  const isItemMissed = (item: SchedulableItem): boolean =>
    assignmentsMap.get(item.id)?.status === 'missed';

  // ---------------- MOVIE SCHEDULING (Mon–Thu, Atomic Franchise Blocks) ----------------

  // 1. Group movies into atomic franchise blocks (or singleton blocks)
  const movieGroups = new Map<string, SchedulableItem[]>();
  for (const m of activeMovies) {
    const key = m.franchiseKey ? `fr:${m.franchiseKey}` : `solo:${m.id}`;
    const list = movieGroups.get(key) || [];
    list.push(m);
    movieGroups.set(key, list);
  }

  interface MovieBlock {
    key: string;
    isFranchise: boolean;
    items: SchedulableItem[];
    isWaitingRelease: boolean;
    hasMissed: boolean;
    hasSpecificDate: boolean;
    requestedDate: string | null;
    earliestRelease: string; // max release date in block if waiting, or baseStart
    isEndOfWatchlist: boolean;
    priorityRank: number;
    queuePos: number;
  }

  const movieBlocks: MovieBlock[] = [];
  let franchiseBlocksScheduled = 0;

  for (const [key, rawItems] of movieGroups.entries()) {
    const isFranchise = key.startsWith('fr:') && rawItems.length > 1;
    const sorted = isFranchise ? sortFranchiseMovies(rawItems) : rawItems;

    // Cascade missed state inside franchise: if movie k is missed, k..end are part of missed shift
    const firstMissedIdx = sorted.findIndex((i) => isItemMissed(i));
    const hasMissed = firstMissedIdx !== -1;

    // Check unreleased content inside block
    const unreleasedItems = sorted.filter((i) => isUnreleased(i.releaseDate, today));
    const hasUnreleased = unreleasedItems.length > 0;
    const allSpecificDate =
      sorted.every((i) => i.addMode === 'specific_date' && i.requestedDate) ||
      (sorted.length === 1 && sorted[0].addMode === 'specific_date' && Boolean(sorted[0].requestedDate));

    if (isFranchise) franchiseBlocksScheduled++;

    if (hasUnreleased && franchiseReleaseMode === 'released_first' && sorted.length > 1) {
      // Split into released consecutive block + unreleased sequel block (never breaks released continuity)
      const releasedPart = sorted.filter((i) => !isUnreleased(i.releaseDate, today));
      const unreleasedPart = sorted.filter((i) => isUnreleased(i.releaseDate, today));

      if (releasedPart.length > 0) {
        movieBlocks.push({
          key: `${key}:released`,
          isFranchise: releasedPart.length > 1,
          items: releasedPart,
          isWaitingRelease: false,
          hasMissed: releasedPart.some((i) => isItemMissed(i)),
          hasSpecificDate: releasedPart.every((i) => i.addMode === 'specific_date' && i.requestedDate),
          requestedDate: releasedPart[0].requestedDate,
          earliestRelease: baseStart,
          isEndOfWatchlist: releasedPart.every((i) => i.addMode === 'end_of_watchlist'),
          priorityRank: blockPriorityRank(releasedPart),
          queuePos: blockQueuePos(releasedPart),
        });
      }

      if (unreleasedPart.length > 0) {
        // Place each unreleased sub-run starting from its release date (consecutive if close)
        const maxRel = unreleasedPart
          .map((i) => i.releaseDate!)
          .sort()
          .pop()!;
        movieBlocks.push({
          key: `${key}:unreleased`,
          isFranchise: unreleasedPart.length > 1,
          items: unreleasedPart,
          isWaitingRelease: true,
          hasMissed: false,
          hasSpecificDate: false,
          requestedDate: null,
          earliestRelease: maxDate(baseStart, maxRel),
          isEndOfWatchlist: unreleasedPart.every((i) => i.addMode === 'end_of_watchlist'),
          priorityRank: blockPriorityRank(unreleasedPart),
          queuePos: blockQueuePos(unreleasedPart),
        });
      }
      continue;
    }

    if (hasUnreleased) {
      // wait_for_release mode OR single unreleased movie
      const maxRel = unreleasedItems
        .map((i) => i.releaseDate!)
        .sort()
        .pop()!;
      const wantsEnd = sorted.every((i) => i.addMode === 'end_of_watchlist');
      movieBlocks.push({
        key,
        isFranchise,
        items: sorted,
        isWaitingRelease: true,
        hasMissed: false,
        hasSpecificDate: allSpecificDate,
        requestedDate: sorted[0].requestedDate,
        earliestRelease: wantsEnd ? maxDate(baseStart, maxRel) : maxDate(baseStart, maxRel),
        isEndOfWatchlist: wantsEnd,
        priorityRank: blockPriorityRank(sorted),
        queuePos: blockQueuePos(sorted),
      });
      continue;
    }

    // Standard released block (standalone or franchise)
    movieBlocks.push({
      key,
      isFranchise,
      items: sorted,
      isWaitingRelease: false,
      hasMissed,
      hasSpecificDate: allSpecificDate,
      requestedDate: sorted[0].requestedDate,
      earliestRelease: baseStart,
      isEndOfWatchlist: sorted.every((i) => i.addMode === 'end_of_watchlist'),
      priorityRank: blockPriorityRank(sorted),
      queuePos: blockQueuePos(sorted),
    });
  }

  // Helper to commit a movie block into assigned consecutive slots
  const commitMovieBlock = (block: MovieBlock, earliest: string) => {
    const slots = findConsecutiveMovieSlots(
      block.items.length,
      earliest,
      excludedSet,
      occupiedMovieDates,
      lockedCalendarDates
    );

    block.items.forEach((item, idx) => {
      const targetDate = slots[idx] || null;
      if (targetDate) {
        occupiedMovieDates.add(targetDate);
      }

      const prev = assignmentsMap.get(item.id)!;
      const oldDate = item.scheduledDate;
      if (oldDate !== targetDate) {
        prev.wasRescheduled = true;
        if (oldDate !== null) rescheduledCount++;
      }

      prev.scheduledDate = targetDate;
      prev.scheduledEndDate = targetDate;

      if (block.isWaitingRelease) {
        prev.status = 'waiting_release';
        waitingReleaseCount++;
      } else if (item.status === 'watching') {
        prev.status = 'watching';
      } else {
        prev.status = targetDate ? 'scheduled' : 'queued';
      }
    });
  };

  // Phase M1: Specific-date blocks (honor user date if >= releaseDate)
  const specificBlocks = movieBlocks
    .filter((b) => b.hasSpecificDate && b.requestedDate)
    .sort((a, b) => (a.requestedDate || '').localeCompare(b.requestedDate || ''));
  for (const block of specificBlocks) {
    const floor = maxDate(block.earliestRelease, maxDate(baseStart, block.requestedDate!));
    commitMovieBlock(block, floor);
  }

  // Phase M2: Unreleased / wait_for_release blocks pinned on/after release date (unless end_of_watchlist)
  const waitingBlocks = movieBlocks
    .filter((b) => !(b.hasSpecificDate && b.requestedDate) && b.isWaitingRelease && !b.isEndOfWatchlist)
    .sort((a, b) => a.earliestRelease.localeCompare(b.earliestRelease));
  for (const block of waitingBlocks) {
    commitMovieBlock(block, block.earliestRelease);
  }

  // Phase M3: Released normal & priority blocks (priority -> missed-first -> queuePos)
  const normalReleasedBlocks = movieBlocks
    .filter((b) => !(b.hasSpecificDate && b.requestedDate) && !b.isWaitingRelease && !b.isEndOfWatchlist)
    .sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (a.hasMissed !== b.hasMissed) return a.hasMissed ? -1 : 1;
      if (a.queuePos !== b.queuePos) return a.queuePos - b.queuePos;
      return a.key.localeCompare(b.key);
    });
  for (const block of normalReleasedBlocks) {
    commitMovieBlock(block, block.earliestRelease);
  }

  // Phase M4: End-of-watchlist blocks (released or waiting)
  const endBlocks = movieBlocks
    .filter((b) => !(b.hasSpecificDate && b.requestedDate) && b.isEndOfWatchlist)
    .sort((a, b) => {
      if (a.isWaitingRelease !== b.isWaitingRelease) return a.isWaitingRelease ? 1 : -1;
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      return a.queuePos - b.queuePos;
    });
  // Compute latest occupied movie date so end-of-watchlist truly goes at the end
  const latestOccupiedMovie = () => {
    let latest = baseStart;
    for (const d of occupiedMovieDates) {
      if (d > latest) latest = d;
    }
    return occupiedMovieDates.size > 0 ? fmt(parseDate(latest).add(1, 'day')) : baseStart;
  };
  for (const block of endBlocks) {
    commitMovieBlock(block, maxDate(latestOccupiedMovie(), block.earliestRelease));
  }

  // ---------------- TV SERIES SCHEDULING (Fri–Sun, 1 Season Per Weekend, Consecutive) ----------------

  const seriesGroups = new Map<string, SchedulableItem[]>();
  for (const s of activeSeasons) {
    const key = s.parentSeriesId ? `tv:${s.parentSeriesId}` : `tv-solo:${s.tmdbId}`;
    const list = seriesGroups.get(key) || [];
    list.push(s);
    seriesGroups.set(key, list);
  }

  const seriesBlocks = Array.from(seriesGroups.entries()).map(([key, rawItems]) => {
    const sorted = sortSeasons(rawItems);
    const hasMissed = sorted.some((i) => isItemMissed(i));
    const hasSpecific = sorted.length === 1 && sorted[0].addMode === 'specific_date' && Boolean(sorted[0].requestedDate);
    return {
      key,
      items: sorted,
      hasMissed,
      hasSpecific,
      requestedDate: sorted[0].requestedDate,
      isEndOfWatchlist: sorted.every((i) => i.addMode === 'end_of_watchlist'),
      priorityRank: blockPriorityRank(sorted),
      queuePos: blockQueuePos(sorted),
    };
  });

  const tvSeriesScheduled = seriesBlocks.length;

  const commitSeriesBlock = (block: (typeof seriesBlocks)[number], earliest: string) => {
    // Separate released seasons from unreleased seasons so unreleased seasons never schedule early
    const released = block.items.filter((i) => !isUnreleased(i.releaseDate, today));
    const unreleased = block.items.filter((i) => isUnreleased(i.releaseDate, today));

    if (released.length > 0) {
      const fridays = findConsecutiveWeekends(
        released.length,
        earliest,
        excludedSet,
        occupiedFridays,
        lockedCalendarDates
      );
      released.forEach((item, idx) => {
        const fri = fridays[idx] || null;
        const sun = fri ? fmt(parseDate(fri).add(2, 'day')) : null;
        if (fri) occupiedFridays.add(fri);

        const prev = assignmentsMap.get(item.id)!;
        if (item.scheduledDate !== fri) {
          prev.wasRescheduled = true;
          if (item.scheduledDate !== null) rescheduledCount++;
        }
        prev.scheduledDate = fri;
        prev.scheduledEndDate = sun;
        prev.status = item.status === 'watching' ? 'watching' : fri ? 'scheduled' : 'queued';
      });
    }

    if (unreleased.length > 0) {
      // Unreleased seasons start on or after their air date on consecutive weekends
      let anchor = earliest;
      const lastReleased = released.length > 0 ? assignmentsMap.get(released[released.length - 1].id)?.scheduledDate : null;
      if (lastReleased) {
        anchor = maxDate(anchor, fmt(parseDate(lastReleased).add(7, 'day')));
      }
      const maxRel = unreleased.map((i) => i.releaseDate!).sort().pop()!;
      anchor = maxDate(anchor, maxRel);

      const fridays = findConsecutiveWeekends(
        unreleased.length,
        anchor,
        excludedSet,
        occupiedFridays,
        lockedCalendarDates
      );
      unreleased.forEach((item, idx) => {
        const fri = fridays[idx] || null;
        const sun = fri ? fmt(parseDate(fri).add(2, 'day')) : null;
        if (fri) occupiedFridays.add(fri);

        const prev = assignmentsMap.get(item.id)!;
        if (item.scheduledDate !== fri) {
          prev.wasRescheduled = true;
          if (item.scheduledDate !== null) rescheduledCount++;
        }
        prev.scheduledDate = fri;
        prev.scheduledEndDate = sun;
        prev.status = 'waiting_release';
        waitingReleaseCount++;
      });
    }
  };

  // Specific date TV seasons
  for (const block of seriesBlocks.filter((b) => b.hasSpecific && b.requestedDate)) {
    const floor = maxDate(baseStart, block.requestedDate!);
    commitSeriesBlock(block, floor);
  }

  // Regular TV series blocks
  const regularSeries = seriesBlocks
    .filter((b) => !(b.hasSpecific && b.requestedDate) && !b.isEndOfWatchlist)
    .sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (a.hasMissed !== b.hasMissed) return a.hasMissed ? -1 : 1;
      if (a.queuePos !== b.queuePos) return a.queuePos - b.queuePos;
      return a.key.localeCompare(b.key);
    });
  for (const block of regularSeries) {
    commitSeriesBlock(block, baseStart);
  }

  // End-of-watchlist TV series
  const endSeries = seriesBlocks
    .filter((b) => !(b.hasSpecific && b.requestedDate) && b.isEndOfWatchlist)
    .sort((a, b) => a.queuePos - b.queuePos);
  for (const block of endSeries) {
    let latest = baseStart;
    for (const f of occupiedFridays) {
      if (f > latest) latest = f;
    }
    const anchor = occupiedFridays.size > 0 ? fmt(parseDate(latest).add(7, 'day')) : baseStart;
    commitSeriesBlock(block, anchor);
  }

  return finalizeSchedule(items, assignmentsMap, {
    rescheduledCount,
    missedDetectedCount,
    franchiseBlocksScheduled,
    tvSeriesScheduled,
    waitingReleaseCount,
  });
}

function finalizeSchedule(
  items: SchedulableItem[],
  assignmentsMap: Map<string, ScheduledAssignment>,
  stats: ScheduleResult['stats']
): ScheduleResult {
  const dailyMap = new Map<
    string,
    { date: string; itemIds: string[]; scheduleType: 'movie' | 'tv_season'; locked: boolean }
  >();

  for (const item of items) {
    const a = assignmentsMap.get(item.id);
    if (!a || !a.scheduledDate || a.status === 'watched') continue;

    if (item.mediaType === 'movie') {
      const existing = dailyMap.get(a.scheduledDate);
      if (existing) {
        existing.itemIds.push(item.id);
        existing.locked = existing.locked || item.locked;
      } else {
        dailyMap.set(a.scheduledDate, {
          date: a.scheduledDate,
          itemIds: [item.id],
          scheduleType: 'movie',
          locked: item.locked,
        });
      }
    } else {
      // TV season occupies Friday, Saturday, Sunday (all 3 days!)
      const fri = parseDate(fridayOfWeekend(a.scheduledDate));
      for (let offset = 0; offset < 3; offset++) {
        const dayStr = fmt(fri.add(offset, 'day'));
        const existing = dailyMap.get(dayStr);
        if (existing) {
          if (!existing.itemIds.includes(item.id)) existing.itemIds.push(item.id);
          existing.locked = existing.locked || item.locked;
        } else {
          dailyMap.set(dayStr, {
            date: dayStr,
            itemIds: [item.id],
            scheduleType: 'tv_season',
            locked: item.locked,
          });
        }
      }
    }
  }

  const dailySchedule = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    assignments: Array.from(assignmentsMap.values()),
    dailySchedule,
    stats,
  };
}

// ---------- Persistence Wrapper ----------

function toSchedulable(doc: IWatchlistItem): SchedulableItem {
  return {
    id: doc._id.toString(),
    tmdbId: doc.tmdbId,
    mediaType: doc.mediaType,
    title: doc.title,
    releaseDate: doc.metadata?.releaseDate || null,
    franchiseKey: doc.franchiseKey || null,
    franchiseName: doc.franchiseName || null,
    franchiseOrder: doc.franchiseOrder ?? null,
    parentSeriesId: doc.parentSeriesId ?? null,
    seasonNumber: doc.seasonNumber ?? null,
    status: doc.status,
    priority: doc.priority,
    addMode: doc.addMode,
    requestedDate: doc.requestedDate || null,
    scheduledDate: doc.scheduledDate || null,
    scheduledEndDate: doc.scheduledEndDate || null,
    locked: Boolean(doc.locked),
    queuePosition: doc.queuePosition ?? 0,
    missedCount: doc.missedCount ?? 0,
  };
}

export async function rebuildUserSchedule(userId: string): Promise<ScheduleResult> {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  const [items, existingLockedDays] = await Promise.all([
    WatchlistItem.find({ userId }),
    Schedule.find({ userId, locked: true }).select('date -_id'),
  ]);

  const today = getLocalToday(user.timezone);
  const result = computeSchedule(items.map(toSchedulable), {
    today,
    startDate: user.preferences.startDate,
    excludedDays: user.preferences.excludedDays || [],
    autoReschedule: user.preferences.autoReschedule,
    paused: user.preferences.paused,
    franchiseReleaseMode: user.preferences.franchiseReleaseMode || 'released_first',
    lockedDates: existingLockedDays.map((d) => d.date),
  });

  // Bulk update watchlist items
  const bulkOps = result.assignments.map((a) => ({
    updateOne: {
      filter: { _id: new mongoose.Types.ObjectId(a.id), userId: new mongoose.Types.ObjectId(userId) },
      update: {
        $set: {
          scheduledDate: a.scheduledDate,
          scheduledEndDate: a.scheduledEndDate,
          status: a.status,
          missedCount: a.missedCount,
        },
      },
    },
  }));
  if (bulkOps.length > 0) {
    await WatchlistItem.bulkWrite(bulkOps);
  }

  // Materialize daily Schedule collection (preserving locked dates with empty items if any)
  const lockedDateSet = new Set(existingLockedDays.map((d) => d.date));
  await Schedule.deleteMany({ userId, locked: false });

  const scheduleDocs = result.dailySchedule.map((d) => ({
    updateOne: {
      filter: { userId: new mongoose.Types.ObjectId(userId), date: d.date },
      update: {
        $set: {
          itemIds: d.itemIds.map((id) => new mongoose.Types.ObjectId(id)),
          scheduleType: d.scheduleType,
          locked: d.locked || lockedDateSet.has(d.date),
        },
      },
      upsert: true,
    },
  }));

  if (scheduleDocs.length > 0) {
    await Schedule.bulkWrite(scheduleDocs);
  }

  return result;
}
