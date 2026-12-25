import { createRng, randInt, type Rng } from './rng.js';

// ตรรกะเกมทั้งหมด ไม่แตะหน้าจอและไม่อ่านนาฬิกาเอง (รับเวลาที่ผ่านไปทาง tick)
// จึงให้บอทเล่นเป็นพันเกมในไม่กี่วินาทีเพื่อจูนความยากได้ — ดู scripts/simulate.mjs
export const COLS = 8;
export const ROWS = 10;
export const COLORS = 5;

export const START_MS = 60_000;
// เพดานเวลา กันไม่ให้ตุนไว้จนหมดความตื่นเต้น แต่ต้องสูงกว่าเวลาเริ่ม ไม่งั้นโบนัสช่วงต้นเกมจะสูญเปล่า
export const MAX_MS = 90_000;
export const COMBO_MS = 2_000;
export const MAX_MULTIPLIER = 5;
// กลุ่ม 2 เม็ดเก็บได้แต่ไม่นับคอมโบ ไม่งั้นจิ้มรัว ๆ โดยไม่มองก็ได้เวลาเพิ่ม
export const COMBO_MIN_GROUP = 3;
export const COMBO_TIME_EVERY = 5;
// จิ้มเม็ดเดี่ยวเสียเวลา ไม่งั้นหลับตาจิ้มรัว ๆ ได้คะแนนใกล้เคียงคนที่ตั้งใจมอง
export const MISS_MS = 1_000;
// โอกาสที่หินใหม่จะเหมือนเม็ดข้างใต้ สุ่มล้วน ๆ แล้วกลุ่มใหญ่แทบไม่เกิด เกมจะไม่มีจังหวะลุ้น
export const STICKY = 0.25;
// ตัวคูณรวมของโบนัสเวลา ลดเหลือ 70% ตามที่ อ.ใหม่ ลองเล่นบนมือถือแล้วรู้สึกว่าได้เวลาเยอะไป
export const BONUS_SCALE = 0.7;
// ทุก ๆ เท่านี้ โบนัสเวลาจะเหลือครึ่งเดียว รับประกันว่าทุกเกมมีวันจบ
export const BONUS_HALF_LIFE_MS = 30_000;

// โหมด Relax ไม่จับเวลา แต่จำกัดจำนวนครั้ง คะแนนจึงมีความหมายและการเลี้ยงกลุ่มใหญ่เป็นการตัดสินใจจริง
export const RELAX_LEVELS = [50, 100, 200] as const;
export type Level = (typeof RELAX_LEVELS)[number];

export type Mode = 'competitive' | 'relax';

export interface Stone { id: number; color: number }

export interface Game {
  mode: Mode;
  moves: Level; // จำนวนครั้งทั้งหมดของเกม ใช้เฉพาะ relax
  movesLeft: number;
  // กระดานประจำวัน: วันที่ และจำนวนหินที่แต่ละคอลัมน์ใช้ไปแล้ว · null = เกมสุ่มปกติ
  daily: { day: string; drawn: number[] } | null;
  grid: Stone[]; // เรียงแถวบนลงล่าง ซ้ายไปขวา
  score: number;
  timeLeft: number;
  elapsed: number;
  started: boolean;
  over: boolean;
  chain: number;
  comboLeft: number;
  bestGroup: number;
  bestChain: number;
  bonusTotal: number;
  nextId: number;
}

export type TapResult =
  | { kind: 'ignored' }
  | { kind: 'single'; lostMs: number }
  | { kind: 'clear'; removed: number[]; color: number; points: number; multiplier: number; bonusMs: number; chain: number; reshuffled: boolean };

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const columns = new Map<string, { rng: Rng; colors: number[] }>();

/**
 * หินเม็ดที่ k ของคอลัมน์ในกระดานวันนั้น แต่ละคอลัมน์มีคิวตายตัวของตัวเอง
 * จะจิ้มลำดับไหนหินชุดเดิมก็ร่วงมาตามลำดับเดิม การเล่นซ้ำจึงวัดการวางแผน ไม่ใช่ดวง
 */
export function dailyColor(day: string, col: number, k: number): number {
  const key = `${day}/${col}`;
  let column = columns.get(key);
  if (!column) columns.set(key, (column = { rng: createRng(hash(key)), colors: [] }));
  const { rng, colors } = column;
  while (colors.length <= k) {
    const below = colors[colors.length - 1];
    colors.push(below !== undefined && rng() < STICKY ? below : randInt(rng, COLORS));
  }
  return colors[k];
}

/** หินเม็ดถัดไปของคอลัมน์ จากคิวประจำวันหรือสุ่มสด */
function drawStone(game: Game, col: number, rng: Rng, below?: Stone): Stone {
  if (!game.daily) return newStone(game, rng, below);
  return { id: game.nextId++, color: dailyColor(game.daily.day, col, game.daily.drawn[col]++) };
}

function newStone(game: { nextId: number }, rng: Rng, below?: Stone): Stone {
  const color = below && rng() < STICKY ? below.color : randInt(rng, COLORS);
  return { id: game.nextId++, color };
}

export function createGame(rng: Rng, mode: Mode = 'competitive', moves: Level = 50, day: string | null = null): Game {
  const game: Game = {
    mode, moves, movesLeft: mode === 'relax' ? moves : 0,
    daily: day ? { day, drawn: new Array(COLS).fill(ROWS) } : null,
    grid: [], score: 0, timeLeft: START_MS, elapsed: 0, started: false, over: false,
    chain: 0, comboLeft: 0, bestGroup: 0, bestChain: 0, bonusTotal: 0, nextId: 1,
  };
  if (day) {
    game.grid = Array.from({ length: COLS * ROWS }, (_, i) => ({ id: game.nextId++, color: dailyColor(day, i % COLS, ROWS - 1 - Math.floor(i / COLS)) }));
    return game;
  }
  do {
    game.grid = Array.from({ length: COLS * ROWS }, () => newStone(game, rng));
  } while (!hasMove(game.grid));
  return game;
}

/** ตำแหน่งของหินสีเดียวกันที่ติดกัน (บน ล่าง ซ้าย ขวา) รวมเม็ดที่จิ้มด้วย */
export function groupAt(grid: Stone[], index: number): number[] {
  const color = grid[index].color;
  const seen = new Set([index]);
  const queue = [index];
  for (const at of queue) {
    const col = at % COLS;
    const next = [at - COLS, at + COLS];
    if (col > 0) next.push(at - 1);
    if (col < COLS - 1) next.push(at + 1);
    for (const n of next) {
      if (n < 0 || n >= grid.length || seen.has(n) || grid[n].color !== color) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return queue;
}

/** กลุ่มใหญ่สุดบนกระดานตอนนี้ ใช้บอกผู้เล่นโหมด Relax ว่าเลี้ยงก้อนได้ใหญ่แค่ไหนแล้ว */
export function biggestGroup(grid: Stone[]): { size: number; color: number } {
  const seen = new Set<number>();
  let best = { size: 0, color: 0 };
  for (let i = 0; i < grid.length; i++) {
    if (seen.has(i)) continue;
    const group = groupAt(grid, i);
    for (const at of group) seen.add(at);
    if (group.length > best.size) best = { size: group.length, color: grid[i].color };
  }
  return best;
}

export function hasMove(grid: Stone[]): boolean {
  return grid.some((_, i) => groupAt(grid, i).length > 1);
}

/** คะแนนโตแบบยกกำลังสอง: เก็บ 10 เม็ดทีเดียวคุ้มกว่าเก็บ 5 เม็ดสองครั้งเกินสองเท่า */
export const groupPoints = (n: number): number => (n < 2 ? 0 : n * (n - 1) * 5);

export const multiplierFor = (chain: number): number =>
  Math.min(MAX_MULTIPLIER, 1 + Math.floor(chain / 3));

export function timeBonus(groupSize: number, chain: number, elapsed: number): number {
  let ms = groupSize >= 15 ? 6_000 : groupSize >= 10 ? 4_000 : groupSize >= 7 ? 2_000 : 0;
  if (groupSize >= COMBO_MIN_GROUP && chain > 0 && chain % COMBO_TIME_EVERY === 0) ms += 3_000;
  return Math.round((ms * BONUS_SCALE * 0.5 ** (elapsed / BONUS_HALF_LIFE_MS)) / 100) * 100;
}

function collapse(game: Game, removed: number[], rng: Rng): void {
  const gone = new Set(removed);
  const next: Stone[] = new Array(game.grid.length);
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const i = r * COLS + c;
      if (!gone.has(i)) next[write-- * COLS + c] = game.grid[i];
    }
    while (write >= 0) {
      next[write * COLS + c] = drawStone(game, c, rng, next[(write + 1) * COLS + c]);
      write--;
    }
  }
  game.grid = next;
}

export function tap(game: Game, index: number, rng: Rng): TapResult {
  if (game.over || !game.grid[index]) return { kind: 'ignored' };
  // นาฬิกาเริ่มเดินที่จิ้มแรก ไม่ต้องมีนับถอยหลัง 3-2-1
  game.started = true;
  const group = groupAt(game.grid, index);
  const relax = game.mode === 'relax';
  if (group.length < 2) {
    // โหมดชิล จิ้มพลาดไม่เสียอะไรเลย
    if (relax) return { kind: 'single', lostMs: 0 };
    game.chain = 0;
    game.comboLeft = 0;
    // เหลือไว้อย่างน้อย 1 ms ให้ tick เป็นที่เดียวที่ตัดสินว่าจบเกม
    const lostMs = Math.min(MISS_MS, game.timeLeft - 1);
    game.timeLeft -= lostMs;
    return { kind: 'single', lostMs };
  }
  const n = group.length;
  if (relax) game.movesLeft -= 1;
  else if (n >= COMBO_MIN_GROUP) {
    game.chain += 1;
    game.comboLeft = COMBO_MS;
  }
  const multiplier = multiplierFor(game.chain);
  const points = groupPoints(n) * multiplier;
  const before = game.timeLeft;
  game.timeLeft = relax ? before : Math.min(MAX_MS, before + timeBonus(n, game.chain, game.elapsed));
  // รายงานเฉพาะเวลาที่ได้จริงหลังชนเพดาน ตัวเลขบนจอจะได้ไม่หลอก
  const bonusMs = game.timeLeft - before;
  game.bonusTotal += bonusMs;
  game.score += points;
  game.bestGroup = Math.max(game.bestGroup, n);
  game.bestChain = Math.max(game.bestChain, game.chain);
  const color = game.grid[index].color;
  const removed = group.map((i) => game.grid[i].id);
  collapse(game, group, rng);
  let reshuffled = false;
  // แทบไม่เกิด แต่ถ้าไม่เหลือกลุ่มให้เก็บเลย ผู้เล่นจะติดตายทั้งที่เวลายังเดิน
  while (!hasMove(game.grid)) {
    // กระดานประจำวันต้องได้ผลเดิมทุกครั้งแม้ในกรณีที่แทบไม่เกิดนี้
    const mix = game.daily ? createRng(hash(`${game.daily.day}/${game.movesLeft}/${game.nextId}`)) : rng;
    game.grid = game.grid.map(() => newStone(game, mix));
    reshuffled = true;
  }
  if (relax && game.movesLeft === 0) game.over = true;
  return { kind: 'clear', removed, color, points, multiplier, bonusMs, chain: game.chain, reshuffled };
}

/** คืน true เฉพาะครั้งที่เวลาหมดพอดี */
export function tick(game: Game, ms: number): boolean {
  if (!game.started || game.over || game.mode === 'relax') return false;
  game.elapsed += ms;
  game.timeLeft = Math.max(0, game.timeLeft - ms);
  if (game.comboLeft > 0) {
    game.comboLeft = Math.max(0, game.comboLeft - ms);
    if (game.comboLeft === 0) game.chain = 0;
  }
  game.over = game.timeLeft === 0;
  return game.over;
}
