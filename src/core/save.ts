import { COLORS, COLS, MAX_MS, RELAX_LEVELS, ROWS, type Game } from './game.js';

const FIELDS = ['score', 'timeLeft', 'elapsed', 'chain', 'comboLeft', 'bestGroup', 'bestChain', 'bonusTotal'] as const;

/** เก็บเฉพาะสี ไม่เก็บ id เพราะ id มีไว้ให้ภาพไล่ตามหินระหว่างเล่นเท่านั้น */
export function serializeGame(game: Game): string {
  const data: Record<string, unknown> = { mode: game.mode, moves: game.moves, daily: game.daily, movesLeft: game.movesLeft, colors: game.grid.map((s) => s.color).join('') };
  for (const key of FIELDS) data[key] = game[key];
  return JSON.stringify(data);
}

/** คืน null ถ้าไม่มีหรือข้อมูลผิดปกติ ผู้เล่นแค่เริ่มเกมใหม่ */
export function parseGame(raw: string | null): Game | null {
  try {
    const data = JSON.parse(raw ?? '') as Record<string, unknown>;
    const colors = data.colors;
    if (typeof colors !== 'string' || colors.length !== COLS * ROWS) return null;
    const grid = [...colors].map((c, i) => ({ id: i + 1, color: Number(c) }));
    if (grid.some((s) => !Number.isInteger(s.color) || s.color >= COLORS)) return null;
    const values = {} as Record<(typeof FIELDS)[number], number>;
    for (const key of FIELDS) {
      const v = data[key];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
      values[key] = v;
    }
    if (values.timeLeft <= 0 || values.timeLeft > MAX_MS) return null;
    // เกมที่บันทึกก่อนมีโหมด Relax ไม่มีช่อง mode ให้ถือเป็นโหมดแข่งเวลา
    const mode = data.mode === 'relax' ? 'relax' : 'competitive';
    // และเกม Relax ที่บันทึกก่อนมีให้เลือกระดับ คือระดับ 50 ครั้ง
    const moves = RELAX_LEVELS.find((n) => n === (data.moves ?? 50));
    if (!moves) return null;
    const movesLeft = mode === 'relax' ? Number(data.movesLeft) : 0;
    if (mode === 'relax' && !(Number.isInteger(movesLeft) && movesLeft > 0 && movesLeft <= moves)) return null;
    let daily: Game['daily'] = null;
    if (data.daily) {
      const { day, drawn } = data.daily as { day: unknown; drawn: unknown };
      if (mode !== 'relax' || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
      if (!Array.isArray(drawn) || drawn.length !== COLS || drawn.some((n) => !Number.isInteger(n) || n < ROWS || n > 2000)) return null;
      daily = { day, drawn: [...drawn] };
    }
    return { ...values, daily, mode, moves, movesLeft, grid, started: true, over: false, nextId: grid.length + 1 };
  } catch {
    return null;
  }
}
