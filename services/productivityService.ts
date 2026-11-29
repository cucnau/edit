import {
  Chapter,
  ChapterSnapshot,
  ChapterSnapshotReason,
  DailyEditStats,
  DeviceDailyEditStats,
  EditProductivityStats,
  TranslationSegment
} from '../types';

export type ProductivityPeriod = 'day' | 'week' | 'month' | 'year';

export interface PeriodStatsRow {
  key: string;
  label: string;
  subLabel?: string;
  wordsEdited: number;
  segmentsDone: number;
  chaptersCount: number;
  isCurrent: boolean;
}

export const createEmptyEditStats = (): EditProductivityStats => ({
  days: {},
  updatedAt: 0
});

export const countWords = (text: string): number => {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
};

export const countSegmentsWords = (segments: TranslationSegment[]): number => {
  if (!Array.isArray(segments) || segments.length === 0) return 0;
  return segments.reduce((sum, seg) => sum + countWords(seg?.natural || ''), 0);
};

// Tính số từ thực sự được thêm hoặc sửa giữa văn bản cũ và mới (tránh trừ âm khi xóa, và vẫn tính công khi sửa thay từ)
export const computeEditedWordsEffort = (prevText: string, nextText: string): number => {
  const prevClean = (prevText || '').trim();
  const nextClean = (nextText || '').trim();
  if (prevClean === nextClean) return 0;
  if (!nextClean) return 0;

  const prevWords = prevClean ? prevClean.split(/\s+/).filter(Boolean) : [];
  const nextWords = nextClean.split(/\s+/).filter(Boolean);

  if (prevWords.length === 0) {
    return nextWords.length;
  }

  // Đếm multiset từ cũ để biết bao nhiêu từ mới/được sửa trong đoạn mới
  const prevFreq = new Map<string, number>();
  for (const w of prevWords) {
    prevFreq.set(w, (prevFreq.get(w) || 0) + 1);
  }

  let modifiedOrAdded = 0;
  for (const w of nextWords) {
    const count = prevFreq.get(w) || 0;
    if (count > 0) {
      prevFreq.set(w, count - 1);
    } else {
      modifiedOrAdded += 1;
    }
  }

  // Nếu chỉ đảo vị trí từ hoặc thay đổi dấu câu/viết hoa khác đi làm diff token = 0 nhưng text vẫn khác -> tính 1
  return modifiedOrAdded > 0 ? modifiedOrAdded : 1;
};

export const getLocalDateKey = (ts: number = Date.now()): string => {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseLocalDateKey = (dateKey: string): Date => {
  const [y, m, d] = dateKey.split('-').map(n => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
};

const getMondayStart = (date: Date): Date => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const day = d.getDay(); // 0 = CN, 1 = T2 ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return d;
};

const ensureDeviceBucket = (
  stats: EditProductivityStats,
  dateKey: string,
  deviceId: string
): { nextStats: EditProductivityStats; day: DailyEditStats; bucket: DeviceDailyEditStats } => {
  const existingDay = stats.days?.[dateKey];
  const existingBucket = existingDay?.byDevice?.[deviceId];

  const bucket: DeviceDailyEditStats = existingBucket
    ? {
        wordsEdited: existingBucket.wordsEdited || 0,
        segmentsDone: existingBucket.segmentsDone || 0,
        chapterIds: Array.isArray(existingBucket.chapterIds) ? [...existingBucket.chapterIds] : [],
        updatedAt: existingBucket.updatedAt || 0
      }
    : {
        wordsEdited: 0,
        segmentsDone: 0,
        chapterIds: [],
        updatedAt: 0
      };

  const day: DailyEditStats = {
    byDevice: {
      ...(existingDay?.byDevice || {}),
      [deviceId]: bucket
    }
  };

  const nextStats: EditProductivityStats = {
    days: {
      ...(stats.days || {}),
      [dateKey]: day
    },
    updatedAt: stats.updatedAt || 0
  };

  return { nextStats, day, bucket };
};

export const recordEditActivity = (
  stats: EditProductivityStats,
  params: {
    deviceId: string;
    wordsDelta?: number;
    segmentsDelta?: number;
    chapterId?: string;
    timestamp?: number;
  }
): EditProductivityStats => {
  const wordsDelta = Math.round(params.wordsDelta || 0);
  const segmentsDelta = Math.round(params.segmentsDelta || 0);
  const chapId = (params.chapterId || '').trim();

  if (wordsDelta === 0 && segmentsDelta === 0 && !chapId) {
    return stats;
  }

  const now = params.timestamp || Date.now();
  const dateKey = getLocalDateKey(now);
  const devId = params.deviceId || 'default_device';

  const { nextStats, bucket } = ensureDeviceBucket(stats || createEmptyEditStats(), dateKey, devId);
  bucket.wordsEdited = Math.max(0, (bucket.wordsEdited || 0) + wordsDelta);
  bucket.segmentsDone = Math.max(0, (bucket.segmentsDone || 0) + segmentsDelta);
  if ((segmentsDelta > 0 || wordsDelta > 0) && chapId && !bucket.chapterIds.includes(chapId)) {
    bucket.chapterIds.push(chapId);
  }
  bucket.updatedAt = now;
  nextStats.updatedAt = Math.max(nextStats.updatedAt || 0, now);

  return nextStats;
};

export const mergeEditStats = (
  localStats: EditProductivityStats | null | undefined,
  cloudStats: EditProductivityStats | null | undefined
): EditProductivityStats => {
  const a = localStats || createEmptyEditStats();
  const b = cloudStats || createEmptyEditStats();

  const versionA = a.backfillVersion || 0;
  const versionB = b.backfillVersion || 0;
  const targetBackfillVersion = Math.max(versionA, versionB);

  const mergedDays: Record<string, DailyEditStats> = {};
  const allDateKeys = new Set<string>([
    ...Object.keys(a.days || {}),
    ...Object.keys(b.days || {})
  ]);

  let maxUpdatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);

  allDateKeys.forEach(dateKey => {
    const dayA = a.days?.[dateKey]?.byDevice || {};
    const dayB = b.days?.[dateKey]?.byDevice || {};
    const allDevices = new Set<string>([...Object.keys(dayA), ...Object.keys(dayB)]);
    const mergedByDevice: Record<string, DeviceDailyEditStats> = {};

    allDevices.forEach(devId => {
      let bA = dayA[devId];
      let bB = dayB[devId];
      if (devId === LEGACY_BACKFILL_DEVICE_ID && versionA !== versionB) {
        if (versionA > versionB) {
          bB = undefined;
        } else {
          bA = undefined;
        }
      }
      if (!bA && bB) {
        mergedByDevice[devId] = {
          wordsEdited: bB.wordsEdited || 0,
          segmentsDone: bB.segmentsDone || 0,
          chapterIds: Array.from(new Set(bB.chapterIds || [])),
          updatedAt: bB.updatedAt || 0
        };
      } else if (bA && !bB) {
        mergedByDevice[devId] = {
          wordsEdited: bA.wordsEdited || 0,
          segmentsDone: bA.segmentsDone || 0,
          chapterIds: Array.from(new Set(bA.chapterIds || [])),
          updatedAt: bA.updatedAt || 0
        };
      } else if (bA && bB) {
        const unionChapters = Array.from(new Set([...(bA.chapterIds || []), ...(bB.chapterIds || [])]));
        const tsA = bA.updatedAt || 0;
        const tsB = bB.updatedAt || 0;
        const newer = tsB >= tsA ? bB : bA;
        mergedByDevice[devId] = {
          wordsEdited: tsA !== tsB ? (newer.wordsEdited || 0) : Math.max(bA.wordsEdited || 0, bB.wordsEdited || 0),
          segmentsDone: tsA !== tsB ? (newer.segmentsDone || 0) : Math.max(bA.segmentsDone || 0, bB.segmentsDone || 0),
          chapterIds: unionChapters,
          updatedAt: Math.max(tsA, tsB)
        };
      }
      if (mergedByDevice[devId]?.updatedAt > maxUpdatedAt) {
        maxUpdatedAt = mergedByDevice[devId].updatedAt;
      }
    });

    if (Object.keys(mergedByDevice).length > 0) {
      mergedDays[dateKey] = { byDevice: mergedByDevice };
    }
  });

  const legacyBackfilledAt = Math.max(a.legacyBackfilledAt || 0, b.legacyBackfilledAt || 0);

  return {
    days: mergedDays,
    updatedAt: maxUpdatedAt,
    ...(legacyBackfilledAt > 0 ? { legacyBackfilledAt } : {}),
    ...(targetBackfillVersion > 0 ? { backfillVersion: targetBackfillVersion } : {})
  };
};

export const LEGACY_BACKFILL_DEVICE_ID = '__legacy_backfill__';
export const CURRENT_BACKFILL_VERSION = 2;

// Quét dữ liệu các chương cũ 1 lần duy nhất (chỉ tính số chữ ở các đoạn đã tick hoàn thành)
export const backfillLegacyChaptersIntoStats = (
  stats: EditProductivityStats,
  chapters: Chapter[],
  nowTs: number = Date.now()
): EditProductivityStats => {
  const base = stats || createEmptyEditStats();
  if ((base.backfillVersion || 0) >= CURRENT_BACKFILL_VERSION && base.legacyBackfilledAt) return base;

  const activeChapters = (chapters || []).filter(c => c && !c.deletedAt);
  if (activeChapters.length === 0) return base;

  // Thu thập các chapterId đã được ghi nhận từ tracking mới để tránh cộng trùng
  const alreadyTrackedChapterIds = new Set<string>();
  const cleanedDays: Record<string, DailyEditStats> = {};
  Object.entries(base.days || {}).forEach(([dateKey, day]) => {
    const byDevice: Record<string, DeviceDailyEditStats> = {};
    Object.entries(day?.byDevice || {}).forEach(([devId, bucket]) => {
      if (devId === LEGACY_BACKFILL_DEVICE_ID) return;
      if (bucket) {
        byDevice[devId] = bucket;
        (bucket.chapterIds || []).forEach(id => {
          if (id) alreadyTrackedChapterIds.add(id);
        });
      }
    });
    if (Object.keys(byDevice).length > 0) {
      cleanedDays[dateKey] = { byDevice };
    }
  });

  let nextStats: EditProductivityStats = {
    days: cleanedDays,
    updatedAt: base.updatedAt || 0,
    legacyBackfilledAt: nowTs,
    backfillVersion: CURRENT_BACKFILL_VERSION
  };

  let changed = Boolean(base.legacyBackfilledAt);

  for (const chap of activeChapters) {
    if (!chap.id || alreadyTrackedChapterIds.has(chap.id)) continue;

    const segments = Array.isArray(chap.result?.segments) ? chap.result.segments : [];
    const validCompletedSet = new Set<number>();
    if (segments.length > 0 && Array.isArray(chap.completedSegments)) {
      chap.completedSegments.forEach(idx => {
        if (typeof idx === 'number' && idx >= 0 && idx < segments.length) {
          validCompletedSet.add(idx);
        }
      });
    }
    const completedCount = validCompletedSet.size;
    let wordsCount = 0;
    validCompletedSet.forEach(idx => {
      wordsCount += countWords(segments[idx]?.natural || '');
    });

    if (wordsCount === 0 && completedCount === 0) continue;

    const chapTs = chap.resultUpdatedAt || chap.timestamp || nowTs;
    const dateKey = getLocalDateKey(chapTs);
    const { nextStats: updated, bucket } = ensureDeviceBucket(
      nextStats,
      dateKey,
      LEGACY_BACKFILL_DEVICE_ID
    );
    nextStats = updated;

    if (!bucket.chapterIds.includes(chap.id)) {
      bucket.wordsEdited = Math.max(0, (bucket.wordsEdited || 0) + wordsCount);
      bucket.segmentsDone = Math.max(0, (bucket.segmentsDone || 0) + completedCount);
      bucket.chapterIds.push(chap.id);
      bucket.updatedAt = nowTs;
      nextStats.updatedAt = Math.max(nextStats.updatedAt || 0, nowTs);
      changed = true;
    }
  }

  return {
    ...nextStats,
    legacyBackfilledAt: nowTs,
    backfillVersion: CURRENT_BACKFILL_VERSION,
    updatedAt: changed ? Math.max(nextStats.updatedAt || 0, nowTs) : Math.max(base.updatedAt || 0, nowTs)
  };
};

interface DayTotals {
  wordsEdited: number;
  segmentsDone: number;
  chapterIds: Set<string>;
}

const summarizeDay = (day?: DailyEditStats): DayTotals => {
  const chapterIds = new Set<string>();
  let wordsEdited = 0;
  let segmentsDone = 0;

  if (day?.byDevice) {
    Object.values(day.byDevice).forEach(dev => {
      if (!dev) return;
      wordsEdited += dev.wordsEdited || 0;
      segmentsDone += dev.segmentsDone || 0;
      (dev.chapterIds || []).forEach(id => {
        if (id) chapterIds.add(id);
      });
    });
  }

  return { wordsEdited, segmentsDone, chapterIds };
};

export const aggregateProductivityByPeriod = (
  stats: EditProductivityStats,
  period: ProductivityPeriod,
  nowTs: number = Date.now()
): { current: PeriodStatsRow; rows: PeriodStatsRow[]; totalWordsAllTime: number; totalSegmentsAllTime: number } => {
  const daysMap = stats?.days || {};
  const todayDate = new Date(nowTs);
  const todayKey = getLocalDateKey(nowTs);

  let totalWordsAllTime = 0;
  let totalSegmentsAllTime = 0;
  Object.values(daysMap).forEach(day => {
    const s = summarizeDay(day);
    totalWordsAllTime += s.wordsEdited;
    totalSegmentsAllTime += s.segmentsDone;
  });

  if (period === 'day') {
    const rows: PeriodStatsRow[] = [];
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - offset, 12, 0, 0, 0);
      const key = getLocalDateKey(d.getTime());
      const sum = summarizeDay(daysMap[key]);
      const dayLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const weekdayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
      rows.push({
        key,
        label: offset === 0 ? 'Hôm nay' : offset === 1 ? 'Hôm qua' : `${weekdayNames[d.getDay()]} ${dayLabel}`,
        subLabel: dayLabel,
        wordsEdited: sum.wordsEdited,
        segmentsDone: sum.segmentsDone,
        chaptersCount: sum.chapterIds.size,
        isCurrent: key === todayKey
      });
    }
    const current = rows[rows.length - 1];
    return { current, rows, totalWordsAllTime, totalSegmentsAllTime };
  }

  if (period === 'week') {
    const thisMonday = getMondayStart(todayDate);
    const weekBuckets = new Map<string, { words: number; segments: number; chapters: Set<string> }>();

    Object.entries(daysMap).forEach(([dateKey, day]) => {
      const d = parseLocalDateKey(dateKey);
      const mon = getMondayStart(d);
      const monKey = getLocalDateKey(mon.getTime());
      const sum = summarizeDay(day);
      if (!weekBuckets.has(monKey)) {
        weekBuckets.set(monKey, { words: 0, segments: 0, chapters: new Set() });
      }
      const b = weekBuckets.get(monKey)!;
      b.words += sum.wordsEdited;
      b.segments += sum.segmentsDone;
      sum.chapterIds.forEach(id => b.chapters.add(id));
    });

    const rows: PeriodStatsRow[] = [];
    for (let w = 7; w >= 0; w--) {
      const mon = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - w * 7, 12, 0, 0, 0);
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 12, 0, 0, 0);
      const monKey = getLocalDateKey(mon.getTime());
      const b = weekBuckets.get(monKey);
      const rangeStr = `${String(mon.getDate()).padStart(2, '0')}/${String(mon.getMonth() + 1).padStart(2, '0')} - ${String(sun.getDate()).padStart(2, '0')}/${String(sun.getMonth() + 1).padStart(2, '0')}`;
      rows.push({
        key: monKey,
        label: w === 0 ? 'Tuần này' : w === 1 ? 'Tuần trước' : rangeStr,
        subLabel: rangeStr,
        wordsEdited: b?.words || 0,
        segmentsDone: b?.segments || 0,
        chaptersCount: b?.chapters.size || 0,
        isCurrent: w === 0
      });
    }
    return { current: rows[rows.length - 1], rows, totalWordsAllTime, totalSegmentsAllTime };
  }

  if (period === 'month') {
    const monthBuckets = new Map<string, { words: number; segments: number; chapters: Set<string> }>();
    Object.entries(daysMap).forEach(([dateKey, day]) => {
      const monthKey = dateKey.slice(0, 7); // YYYY-MM
      const sum = summarizeDay(day);
      if (!monthBuckets.has(monthKey)) {
        monthBuckets.set(monthKey, { words: 0, segments: 0, chapters: new Set() });
      }
      const b = monthBuckets.get(monthKey)!;
      b.words += sum.wordsEdited;
      b.segments += sum.segmentsDone;
      sum.chapterIds.forEach(id => b.chapters.add(id));
    });

    const rows: PeriodStatsRow[] = [];
    for (let m = 11; m >= 0; m--) {
      const d = new Date(todayDate.getFullYear(), todayDate.getMonth() - m, 1, 12, 0, 0, 0);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const b = monthBuckets.get(monthKey);
      rows.push({
        key: monthKey,
        label: m === 0 ? 'Tháng này' : `Thg ${d.getMonth() + 1}/${d.getFullYear()}`,
        subLabel: `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`,
        wordsEdited: b?.words || 0,
        segmentsDone: b?.segments || 0,
        chaptersCount: b?.chapters.size || 0,
        isCurrent: m === 0
      });
    }
    return { current: rows[rows.length - 1], rows, totalWordsAllTime, totalSegmentsAllTime };
  }

  // Năm (year)
  const yearBuckets = new Map<number, { words: number; segments: number; chapters: Set<string> }>();
  const currentYear = todayDate.getFullYear();
  Object.entries(daysMap).forEach(([dateKey, day]) => {
    const y = parseInt(dateKey.slice(0, 4), 10);
    if (isNaN(y)) return;
    const sum = summarizeDay(day);
    if (!yearBuckets.has(y)) {
      yearBuckets.set(y, { words: 0, segments: 0, chapters: new Set() });
    }
    const b = yearBuckets.get(y)!;
    b.words += sum.wordsEdited;
    b.segments += sum.segmentsDone;
    sum.chapterIds.forEach(id => b.chapters.add(id));
  });

  const yearsSet = new Set<number>([currentYear - 2, currentYear - 1, currentYear, ...Array.from(yearBuckets.keys())]);
  const sortedYears = Array.from(yearsSet).sort((a, b) => a - b);

  const rows: PeriodStatsRow[] = sortedYears.map(y => {
    const b = yearBuckets.get(y);
    return {
      key: String(y),
      label: y === currentYear ? `Năm nay (${y})` : `Năm ${y}`,
      subLabel: String(y),
      wordsEdited: b?.words || 0,
      segmentsDone: b?.segments || 0,
      chaptersCount: b?.chapters.size || 0,
      isCurrent: y === currentYear
    };
  });

  const current = rows.find(r => r.isCurrent) || rows[rows.length - 1];
  return { current, rows, totalWordsAllTime, totalSegmentsAllTime };
};

// --- HELPER LỊCH SỬ PHIÊN BẢN TỪNG CHƯƠNG ---
const MAX_SNAPSHOTS_PER_CHAPTER = 12;
const MAX_SNAPSHOTS_BYTE_BUDGET = 420_000;

export const createChapterSnapshotObject = (params: {
  segments: TranslationSegment[];
  completedSegments: number[];
  label: string;
  reason: ChapterSnapshotReason;
  timestamp?: number;
}): ChapterSnapshot => {
  const ts = params.timestamp || Date.now();
  const cleanSegments = (params.segments || []).map(s => ({
    source: s.source || '',
    natural: s.natural || '',
    quick: s.quick || '',
    deepl: s.deepl || ''
  }));
  const cleanCompleted = Array.from(new Set(params.completedSegments || []))
    .filter(idx => idx >= 0 && idx < cleanSegments.length)
    .sort((a, b) => a - b);

  return {
    id: `snap_${ts}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: ts,
    label: params.label,
    reason: params.reason,
    segments: cleanSegments,
    completedSegments: cleanCompleted,
    wordCount: countSegmentsWords(cleanSegments)
  };
};

export const areSnapshotsContentEqual = (a: ChapterSnapshot, b: ChapterSnapshot): boolean => {
  if (a.segments.length !== b.segments.length) return false;
  if (a.completedSegments.length !== b.completedSegments.length) return false;
  for (let i = 0; i < a.completedSegments.length; i++) {
    if (a.completedSegments[i] !== b.completedSegments[i]) return false;
  }
  for (let i = 0; i < a.segments.length; i++) {
    if (
      a.segments[i].source !== b.segments[i].source ||
      a.segments[i].natural !== b.segments[i].natural ||
      a.segments[i].quick !== b.segments[i].quick ||
      a.segments[i].deepl !== b.segments[i].deepl
    ) {
      return false;
    }
  }
  return true;
};

export const appendChapterSnapshot = (
  existing: ChapterSnapshot[] | undefined,
  newSnap: ChapterSnapshot
): ChapterSnapshot[] => {
  const list = Array.isArray(existing) ? [...existing] : [];
  if (newSnap.segments.length === 0) return list;

  // Tránh lưu trùng lặp nếu bản mới nhất giống hệt
  const latest = list[0];
  if (latest && areSnapshotsContentEqual(latest, newSnap) && newSnap.reason !== 'manual') {
    return list;
  }

  let nextList = [newSnap, ...list].slice(0, MAX_SNAPSHOTS_PER_CHAPTER);

  // Kiểm soát kích thước JSON để tài liệu chương luôn an toàn dưới giới hạn 1MB của Firestore
  while (nextList.length > 1) {
    try {
      const approxBytes = JSON.stringify(nextList).length;
      if (approxBytes <= MAX_SNAPSHOTS_BYTE_BUDGET) break;
    } catch {
      break;
    }
    // Ưu tiên bỏ bản tự động cũ nhất trước; nếu không còn thì bỏ bản cũ nhất cuối danh sách
    let removeIdx = -1;
    for (let i = nextList.length - 1; i >= 1; i--) {
      if (nextList[i].reason !== 'manual') {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx === -1) removeIdx = nextList.length - 1;
    nextList.splice(removeIdx, 1);
  }

  return nextList;
};

export const sortChaptersNatural = (chapters: Chapter[]): Chapter[] => {
  return [...chapters].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'vi', { numeric: true, sensitivity: 'base' })
  );
};
