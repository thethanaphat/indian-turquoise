import { COLORS, COLS, MAX_MS, RELAX_MOVES, ROWS, type Game } from './game.js';

const FIELDS = ['score', 'timeLeft', 'elapsed', 'chain', 'comboLeft', 'bestGroup', 'bestChain', 'bonusTotal'] as const;

/** เก็บเฉพาะสี ไม่เก็บ id เพราะ id มีไว้ให้ภาพไล่ตามหินระหว่างเล่นเท่านั้น */
export function serializeGame(game: Game): string {
  const data: Record<string, unknown> = { mode: game.mode, movesLeft: game.movesLeft, colors: game.grid.map((s) => s.color).join('') };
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
    const movesLeft = mode === 'relax' ? Number(data.movesLeft) : 0;
    if (mode === 'relax' && !(Number.isInteger(movesLeft) && movesLeft > 0 && movesLeft <= RELAX_MOVES)) return null;
    return { ...values, mode, movesLeft, grid, started: true, over: false, nextId: grid.length + 1 };
  } catch {
    return null;
  }
}
