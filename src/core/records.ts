export interface Entry { score: number; group: number; chain: number; at: number }
export interface Records { games: number; top: Entry[] }

export const TOP_SIZE = 5;

/** อ่านแบบไม่เชื่อใจ: ข้อมูลในเครื่องเสียหรือถูกแก้ ก็แค่เริ่มใหม่ เกมต้องไม่พัง */
export function parseRecords(raw: string | null): Records {
  try {
    const data = JSON.parse(raw ?? '') as Partial<Records> | null;
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    const top = (Array.isArray(data?.top) ? data.top : [])
      .filter((e) => e && num(e.score) && num(e.group) && num(e.chain) && num(e.at))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_SIZE);
    return { games: num(data?.games) ? Math.floor(data.games) : top.length, top };
  } catch {
    return { games: 0, top: [] };
  }
}

/** rank: อันดับที่ได้ (0 = สถิติใหม่) หรือ -1 ถ้าไม่ติดตาราง */
export function addEntry(records: Records, entry: Entry): { records: Records; rank: number } {
  const top = entry.score > 0
    ? [...records.top, entry].sort((a, b) => b.score - a.score).slice(0, TOP_SIZE)
    : records.top;
  return { records: { games: records.games + 1, top }, rank: top.indexOf(entry) };
}
