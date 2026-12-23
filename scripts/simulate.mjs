// ให้บอทเล่นหลายระดับฝีมือ ดูว่าเกมหนึ่งยาวเท่าไรและได้กี่คะแนน ใช้ตอนปรับตัวเลขใน core/game.ts
// วิธีใช้: npm test && node scripts/simulate.mjs
import * as G from '../.test-build/core/game.js';
import { createRng } from '../.test-build/core/rng.js';

// look = จำนวนจุดที่กวาดตาก่อนเลือกกลุ่มใหญ่สุด, pace = มิลลิวินาทีต่อจิ้ม
const bots = {
  'มือใหม่': { look: 5, pace: 1500 },
  'ทั่วไป': { look: 12, pace: 1100 },
  'คล่อง': { look: 25, pace: 850 },
  'เซียน': { look: 80, pace: 600 },
  'จิ้มรัวไม่มอง': { look: 1, pace: 200 },
};
for (const [name, bot] of Object.entries(bots)) {
  const runs = [];
  for (let seed = 1; seed <= 300; seed++) {
    const rng = createRng(seed);
    const g = G.createGame(rng);
    while (!g.over) {
      let best = 0, size = 0;
      for (let k = 0; k < bot.look; k++) {
        const i = Math.floor(rng() * g.grid.length);
        const n = G.groupAt(g.grid, i).length;
        if (n > size) { best = i; size = n; }
      }
      G.tap(g, best, rng);
      G.tick(g, bot.pace * (0.7 + rng() * 0.6));
    }
    runs.push(g);
  }
  const mid = (f) => runs.map(f).sort((a, b) => a - b)[150];
  console.log(name.padEnd(14), `เวลา ${(mid((g) => g.elapsed) / 1000).toFixed(0)}s (นานสุด ${(Math.max(...runs.map((g) => g.elapsed)) / 1000).toFixed(0)}s)`,
    `คะแนน ${mid((g) => g.score)}`, `กลุ่มใหญ่สุด ${mid((g) => g.bestGroup)}`, `คอมโบ ${mid((g) => g.bestChain)}`);
}

// Relax: การเลี้ยงกลุ่มใหญ่ต้องคุ้มกว่าการเก็บก้อนใหญ่สุดที่เห็นทันที ไม่งั้นโหมดนี้ไม่มีอะไรให้คิด
const groups = (g) => {
  const seen = new Set(), out = [];
  g.grid.forEach((s, i) => {
    if (seen.has(i)) return;
    const q = G.groupAt(g.grid, i);
    q.forEach((k) => seen.add(k));
    if (q.length > 1) out.push({ i, n: q.length, color: s.color });
  });
  return out.sort((a, b) => b.n - a.n);
};
const relax = {
  'เก็บก้อนใหญ่สุดทันที': (g) => groups(g)[0].i,
  'เลี้ยงทีละสี': (g, memo) => {
    const all = groups(g);
    memo.keep ??= 0;
    const mine = all.filter((x) => x.color === memo.keep);
    const others = all.filter((x) => x.color !== memo.keep);
    // เก็บเมื่อก้อนโตพอ หรือใกล้หมดจำนวนครั้ง
    if (mine[0] && (mine[0].n >= 30 || g.movesLeft === 1 || !others.length)) return mine[0].i;
    return (others[0] ?? mine[0]).i;
  },
};
for (const moves of G.RELAX_LEVELS) for (const [name, pick] of Object.entries(relax)) {
  const runs = [];
  for (let seed = 1; seed <= 300; seed++) {
    const rng = createRng(seed), memo = {};
    const g = G.createGame(rng, 'relax', moves);
    while (!g.over) G.tap(g, pick(g, memo), rng);
    runs.push(g);
  }
  const mid = (f) => runs.map(f).sort((a, b) => a - b)[150];
  console.log(`Relax ${moves} ${name}`.padEnd(32), `คะแนน ${mid((g) => g.score)} (สูงสุด ${Math.max(...runs.map((g) => g.score))})`, `กลุ่มใหญ่สุด ${mid((g) => g.bestGroup)}`);
}
