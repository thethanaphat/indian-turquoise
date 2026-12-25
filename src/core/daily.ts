import { COLORS, createGame, groupAt, tap, type Game } from './game.js';

export interface DailyEntry { score: number; group: number; tries: number; stars: number }
export type DailyLog = Record<string, DailyEntry>;

const two = (n: number) => String(n).padStart(2, '0');

/** วันตามเวลาในเครื่องผู้เล่น กระดานใหม่มาตอนเที่ยงคืน */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  // ใช้เที่ยงวัน กันวันเพี้ยนในประเทศที่ปรับเวลาออมแสง
  return dayKey(new Date(y, m - 1, d + n, 12));
}

/** บอทเลี้ยงทีละสี เก็บเมื่อก้อนโตถึง size ใช้ตั้งเกณฑ์ดาวให้พอดีกับความใจดีของกระดานวันนั้น */
export function botPlay(game: Game, keep: number, size: number): number {
  const unused = () => 0;
  while (!game.over) {
    const seen = new Set<number>();
    let mine = { at: -1, n: 1 };
    let other = { at: -1, n: 1 };
    game.grid.forEach((stone, i) => {
      if (seen.has(i)) return;
      const group = groupAt(game.grid, i);
      for (const at of group) seen.add(at);
      if (stone.color === keep) {
        if (group.length > mine.n) mine = { at: i, n: group.length };
      } else if (group.length > other.n) other = { at: i, n: group.length };
    });
    const harvest = mine.at >= 0 && (mine.n >= size || game.movesLeft === 1 || other.at < 0);
    tap(game, harvest ? mine.at : other.at, unused);
  }
  return game.score;
}

export function botScores(day: string): number[] {
  const scores: number[] = [];
  for (let keep = 0; keep < COLORS; keep++) {
    for (const size of [20, 30, 40]) scores.push(botPlay(createGame(() => 0, 'relax', 50, day), keep, size));
  }
  return scores.sort((a, b) => a - b);
}

const targets = new Map<string, number[]>();

/**
 * คะแนนที่ต้องได้สำหรับ 1, 2, 3 ดาว คิดจากฝีมือบอทบนกระดานวันนั้น เพราะบางวันหินเข้าทางกว่าวันอื่น
 * 3 ดาว = ชนะบอทที่ดีที่สุด 10% ทดลองกับ 20 วันแล้วทำได้จริงทุกวัน แต่ต้องวางแผน
 */
export function dailyTargets(day: string): number[] {
  let t = targets.get(day);
  if (!t) {
    const scores = botScores(day);
    const top = Math.max(scores[scores.length - 1] * 1.1, scores[scores.length >> 1] * 1.8);
    targets.set(day, (t = [0.5, 0.75, 1].map((part) => Math.round((top * part) / 100) * 100)));
  }
  return t;
}

export const starsFor = (score: number, day: string): number => dailyTargets(day).filter((t) => score >= t).length;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** อ่านแบบไม่เชื่อใจ วันที่ข้อมูลเสียถูกข้าม วันอื่นยังอยู่ */
export function parseDaily(raw: string | null): DailyLog {
  const log: DailyLog = {};
  try {
    for (const [day, e] of Object.entries((JSON.parse(raw ?? '') ?? {}) as DailyLog)) {
      const numbers = [e?.score, e?.group, e?.tries, e?.stars];
      if (!DAY.test(day) || numbers.some((n) => !Number.isFinite(n) || n < 0) || e.stars > 3) continue;
      log[day] = { score: e.score, group: e.group, tries: e.tries, stars: e.stars };
    }
  } catch {
    // ยังไม่มีหรืออ่านไม่ได้ เริ่มใหม่
  }
  return log;
}

export function addDaily(log: DailyLog, day: string, score: number, group: number): { log: DailyLog; best: boolean } {
  const old = log[day];
  const best = !old || score > old.score;
  const entry = {
    score: Math.max(score, old?.score ?? 0),
    group: Math.max(group, old?.group ?? 0),
    tries: (old?.tries ?? 0) + 1,
    stars: Math.max(starsFor(score, day), old?.stars ?? 0),
  };
  return { log: { ...log, [day]: entry }, best };
}

/** จำนวนวันที่เล่นติดต่อกัน วันนี้ยังไม่เล่นก็ยังไม่ขาด จนกว่าจะข้ามไปทั้งวัน */
export function streaks(log: DailyLog, today: string): { now: number; longest: number } {
  let now = 0;
  for (let d = log[today] ? today : addDays(today, -1); log[d]; d = addDays(d, -1)) now++;
  let longest = 0;
  let run = 0;
  let previous = '';
  for (const day of Object.keys(log).sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { now, longest };
}
