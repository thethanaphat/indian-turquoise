import { COLORS, createGame, groupAt, tap, type Game } from './game.js';

export interface DailyEntry {
  score: number; group: number; tries: number; stars: number;
  /** คะแนนรอบแรกของวัน และรอบที่ได้ 3 ดาวครั้งแรก · 0 = ไม่รู้ (ข้อมูลก่อนเริ่มเก็บ) หรือยังไม่ได้ */
  first: number; full: number;
}
export type DailyLog = Record<string, DailyEntry>;

const two = (n: number) => String(n).padStart(2, '0');

/** วันตามเวลาในเครื่องผู้เล่น กระดานใหม่มาตอนเที่ยงคืน */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  // ใช้เที่ยงวัน กันวันเพี้ยนในประเทศที่ปรับเวลาออมแสง
  return dayKey(new Date(y, m - 1, d + n, 12));
}

interface Group { size: number; at: number; color: number }

function groupsOf(game: Game): Group[] {
  const seen = new Uint8Array(game.grid.length);
  const out: Group[] = [];
  game.grid.forEach((stone, i) => {
    if (seen[i]) return;
    const group = groupAt(game.grid, i);
    for (const at of group) seen[at] = 1;
    if (group.length > 1) out.push({ size: group.length, at: i, color: stone.color });
  });
  return out;
}

const unused = () => 0;

/** บอทเลี้ยงสี keep: มองล่วงหน้าหนึ่งก้าวว่าจิ้มตรงไหนแล้วก้อนที่เลี้ยงโตสุด และเก็บเมื่อโตถึง size */
export function botPlay(game: Game, keep: number, size: number): number {
  while (!game.over) {
    const groups = groupsOf(game);
    const mine = groups.filter((g) => g.color === keep).sort((a, b) => b.size - a.size)[0];
    const others = groups.filter((g) => g.color !== keep);
    if (mine && (mine.size >= size || game.movesLeft === 1 || !others.length)) {
      tap(game, mine.at, unused);
      continue;
    }
    let pick = others[0].at;
    let best = -1;
    for (const { at } of others) {
      const trial: Game = { ...game, daily: game.daily && { ...game.daily, drawn: [...game.daily.drawn] } };
      tap(trial, at, unused);
      let biggest = 0;
      let spread = 0;
      for (const g of groupsOf(trial)) {
        if (g.color !== keep) continue;
        biggest = Math.max(biggest, g.size);
        spread += g.size ** 2;
      }
      const value = biggest ** 2 + spread * 0.3;
      if (value > best) { best = value; pick = at; }
    }
    tap(game, pick, unused);
  }
  return game.score;
}

const targets = new Map<string, number[]>();
// ค่าเฉลี่ยของบอทจาก 200 กระดานนับจาก 25 ธ.ค. 2569 ถ้าแก้บอทหรือกติกากระดานต้องวัดใหม่
const USUAL = 11_900;
// 3 ดาวเทียบจากฝีมือ อ.ใหม่: 25 ธ.ค. ได้ 22,000-26,000 ใน 4-5 รอบ · 26 ธ.ค. เป้า 24,100 ใช้กว่า 20 รอบซึ่งโหดไป
const STAR_FACTORS = [1, 1.35, 1.7];

/**
 * คะแนนที่ต้องได้สำหรับ 1, 2, 3 ดาว คิดจากบอทบนกระดานวันนั้น เพราะบางวันหินเข้าทางกว่าวันอื่น
 * แต่เชื่อบอทแค่ครึ่งเดียว อีกครึ่งใช้ค่าปกติ เพราะกระดานที่บอทเล่นได้ดีไม่ได้ง่ายสำหรับคนตามไปด้วย
 * ใช้ค่าเฉลี่ย 5 รอบที่ดีที่สุด ไม่ใช่รอบเดียว รอบเดียวแกว่งตามโชคของบอท (ลอง 20 วัน คลาด 10% เทียบกับ 18%)
 */
export function dailyTargets(day: string): number[] {
  let t = targets.get(day);
  if (!t) {
    const scores: number[] = [];
    for (let keep = 0; keep < COLORS; keep++) {
      for (const size of [25, 32, 40]) scores.push(botPlay(createGame(unused, 'relax', 50, day), keep, size));
    }
    const bot = scores.sort((a, b) => b - a).slice(0, 5).reduce((sum, n) => sum + n, 0) / 5;
    const base = (bot + USUAL) / 2;
    targets.set(day, (t = STAR_FACTORS.map((f) => Math.round((base * f) / 100) * 100)));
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
      // สองช่องนี้เพิ่มทีหลัง วันเก่าไม่มีก็ต้องไม่ทำให้ทั้งวันหาย
      const extra = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
      log[day] = { score: e.score, group: e.group, tries: e.tries, stars: e.stars, first: extra(e.first), full: extra(e.full) };
    }
  } catch {
    // ยังไม่มีหรืออ่านไม่ได้ เริ่มใหม่
  }
  return log;
}

export function addDaily(log: DailyLog, day: string, score: number, group: number): { log: DailyLog; best: boolean } {
  const old = log[day];
  const best = !old || score > old.score;
  const tries = (old?.tries ?? 0) + 1;
  const stars = starsFor(score, day);
  const entry = {
    score: Math.max(score, old?.score ?? 0),
    group: Math.max(group, old?.group ?? 0),
    tries,
    stars: Math.max(stars, old?.stars ?? 0),
    first: old ? old.first : score,
    full: old?.stars === 3 ? old.full : stars === 3 ? tries : 0,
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
