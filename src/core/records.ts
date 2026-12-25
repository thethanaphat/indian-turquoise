export interface Entry { score: number; group: number; chain: number; at: number }
export interface Records { games: number; top: Entry[]; bestGroup: number; bestChain: number; longestMs: number; recent: number[] }

export const TOP_SIZE = 5;
// สถิติสูงสุดตันได้ แต่ค่าเฉลี่ยเกมล่าสุดยังบอกได้ว่าฝีมือขยับหรือเปล่า
export const RECENT_SIZE = 10;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** อ่านแบบไม่เชื่อใจ: ข้อมูลในเครื่องเสียหรือถูกแก้ ก็แค่เริ่มใหม่ เกมต้องไม่พัง */
export function parseRecords(raw: string | null): Records {
  let data: Partial<Records> | null = null;
  try {
    data = JSON.parse(raw ?? '') as Partial<Records> | null;
  } catch {
    // ใช้ค่าว่างด้านล่าง
  }
  const top = (Array.isArray(data?.top) ? data.top : [])
    .filter((e) => e && num(e.score) && num(e.group) && num(e.chain) && num(e.at))
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_SIZE);
  // ค่าสูงสุดต้องไม่ต่ำกว่าที่เห็นในตารางอันดับ แม้ข้อมูลบางช่องหายไป
  return {
    games: num(data?.games) ? Math.floor(data.games) : top.length,
    top,
    bestGroup: Math.max(num(data?.bestGroup) ? data.bestGroup : 0, ...top.map((e) => e.group)),
    bestChain: Math.max(num(data?.bestChain) ? data.bestChain : 0, ...top.map((e) => e.chain)),
    longestMs: num(data?.longestMs) ? data.longestMs : 0,
    recent: (Array.isArray(data?.recent) ? data.recent : []).filter(num).slice(-RECENT_SIZE),
  };
}

/** rank: อันดับที่ได้ (0 = สถิติใหม่) หรือ -1 ถ้าไม่ติดตาราง */
export function addEntry(records: Records, entry: Entry, elapsedMs = 0): { records: Records; rank: number } {
  const top = entry.score > 0
    ? [...records.top, entry].sort((a, b) => b.score - a.score).slice(0, TOP_SIZE)
    : records.top;
  return {
    records: {
      games: records.games + 1,
      top,
      bestGroup: Math.max(records.bestGroup, entry.group),
      bestChain: Math.max(records.bestChain, entry.chain),
      longestMs: Math.max(records.longestMs, elapsedMs),
      recent: [...records.recent, entry.score].slice(-RECENT_SIZE),
    },
    rank: top.indexOf(entry),
  };
}
