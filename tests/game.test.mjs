import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../.test-build/core/game.js';
import { createRng } from '../.test-build/core/rng.js';
import { addEntry, parseRecords } from '../.test-build/core/records.js';
import * as D from '../.test-build/core/daily.js';
import { parseGame, serializeGame } from '../.test-build/core/save.js';

const EMPTY = { games: 0, top: [], bestGroup: 0, bestChain: 0, longestMs: 0, recent: [] };

// กระดานลายหมากรุก: ไม่มีสีติดกันเลย แล้วค่อยระบายกลุ่มที่อยากทดสอบทับ
function board(paint = {}) {
  const g = G.createGame(createRng(1));
  g.grid = g.grid.map((s, i) => ({ ...s, color: (Math.floor(i / G.COLS) + i % G.COLS) % 2 }));
  for (const [i, color] of Object.entries(paint)) g.grid[i].color = color;
  return g;
}

test('กลุ่มต้องไม่ทะลุขอบซ้ายขวา และไม่นับแนวทแยง', () => {
  const g = board({ 7: 3, 8: 3, 20: 4, 29: 4 });
  assert.deepEqual(G.groupAt(g.grid, 7), [7]);
  assert.deepEqual(G.groupAt(g.grid, 20), [20]);
});

test('เก็บกลุ่มแล้วหินบนร่วงลงมา เติมเต็มกระดานเสมอ', () => {
  const g = board({ 64: 3, 72: 3, 73: 3 });
  const above = g.grid[56].id;
  const r = G.tap(g, 72, createRng(2));
  assert.equal(r.kind, 'clear');
  assert.equal(r.removed.length, 3);
  assert.equal(r.points, 30);
  assert.equal(g.grid[72].id, above);
  assert.equal(new Set(g.grid.map((s) => s.id)).size, G.COLS * G.ROWS);
});

test('เก็บทีเดียวเยอะคุ้มกว่าแบ่งเก็บ', () => {
  assert.ok(G.groupPoints(10) > 2 * G.groupPoints(5));
});

test('จิ้มเม็ดเดี่ยว: ไม่ได้คะแนน และคอมโบขาด', () => {
  const g = board(); g.chain = 4; g.comboLeft = 1000;
  assert.equal(G.tap(g, 0, createRng(1)).kind, 'single');
  assert.equal(g.score, 0); assert.equal(g.chain, 0);
  assert.equal(g.timeLeft, G.START_MS - G.MISS_MS);
});

test('กลุ่ม 2 เม็ดไม่เพิ่มคอมโบ แต่ไม่ทำให้ขาด', () => {
  const g = board({ 0: 3, 1: 3 }); g.chain = 2; g.comboLeft = 1000;
  G.tap(g, 0, createRng(1));
  assert.equal(g.chain, 2); assert.equal(g.comboLeft, 1000);
});

test('คอมโบครบ 5 ได้เวลาเพิ่ม และช้าเกินกำหนดคอมโบหมด', () => {
  const g = board({ 0: 3, 1: 3, 2: 3 }); g.chain = 4; g.comboLeft = 1000; g.timeLeft = 20_000;
  const r = G.tap(g, 0, createRng(1));
  assert.equal(r.bonusMs, 2100); assert.equal(g.timeLeft, 22_100);
  G.tick(g, G.COMBO_MS);
  assert.equal(g.chain, 0);
});

test('กลุ่มใหญ่ได้เวลาเพิ่ม, โบนัสลดลงตามเวลา, ไม่เกินเพดาน', () => {
  assert.ok(G.timeBonus(15, 1, 0) > G.timeBonus(10, 1, 0));
  assert.equal(G.timeBonus(6, 1, 0), 0);
  assert.equal(G.timeBonus(10, 1, G.BONUS_HALF_LIFE_MS), 1400);
  const g = board({ 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3 });
  g.timeLeft = G.MAX_MS;
  assert.equal(G.tap(g, 0, createRng(1)).bonusMs, 0);
  assert.equal(g.timeLeft, G.MAX_MS);
});

test('นาฬิกาเริ่มที่จิ้มแรก หมดเวลาแล้วจิ้มไม่ได้', () => {
  const g = board({ 0: 3, 1: 3 });
  G.tick(g, 5000); assert.equal(g.timeLeft, G.START_MS);
  G.tap(g, 0, createRng(1));
  assert.equal(G.tick(g, 60_000), true);
  assert.equal(G.tick(g, 1), false);
  assert.equal(G.tap(g, 0, createRng(1)).kind, 'ignored');
});

test('สถิติ: เรียงอันดับ เก็บ 5 อันดับ และข้อมูลเสียไม่พัง', () => {
  assert.deepEqual(parseRecords('{พัง'), EMPTY);
  assert.deepEqual(parseRecords('null'), EMPTY);
  assert.equal(parseRecords('{"top":[null,{"score":"x"}]}').top.length, 0);
  let rec = parseRecords(null);
  for (const score of [10, 50, 30, 20, 40]) rec = addEntry(rec, { score, group: 2, chain: 1, at: 1 }).records;
  assert.equal(addEntry(rec, { score: 60, group: 2, chain: 1, at: 1 }).rank, 0);
  assert.equal(addEntry(rec, { score: 5, group: 2, chain: 1, at: 1 }).rank, -1);
  assert.equal(rec.top[0].score, 50); assert.equal(rec.games, 5);
});

test('สถิติที่ขาดบางช่องยังอ่านได้ และค่าสูงสุดไม่ถูกทับด้วยเกมที่แย่กว่า', () => {
  const old = parseRecords('{"games":7,"top":[{"score":900,"group":12,"chain":4,"at":1},{"score":500,"group":3,"chain":9,"at":2}]}');
  assert.deepEqual([old.games, old.top.length, old.bestGroup, old.bestChain], [7, 2, 12, 9]);
  const next = addEntry(old, { score: 10, group: 2, chain: 1, at: 3 }, 65_000).records;
  assert.deepEqual([next.games, next.bestGroup, next.bestChain, next.longestMs], [8, 12, 9, 65_000]);
  assert.deepEqual(parseRecords(JSON.stringify(next)), next);
});

test('บันทึกเกมกลางคันแล้วเปิดกลับมาได้เหมือนเดิมและเล่นต่อได้', () => {
  const rng = createRng(5);
  const g = G.createGame(rng);
  for (let i = 0; i < 80; i++) if (G.groupAt(g.grid, i).length > 2) { G.tap(g, i, rng); break; }
  G.tick(g, 700.5);
  const back = parseGame(serializeGame(g));
  const plain = ({ grid, nextId, ...rest }) => ({ ...rest, colors: grid.map((s) => s.color) });
  assert.deepEqual(plain(back), plain(g));
  const i = back.grid.findIndex((_, k) => G.groupAt(back.grid, k).length > 1);
  assert.equal(G.tap(back, i, rng).kind, 'clear');
  assert.equal(new Set(back.grid.map((s) => s.id)).size, 80);
});

test('เกมที่บันทึกไว้เสียหรือผิดปกติ ให้ถือว่าไม่มี', () => {
  const good = JSON.parse(serializeGame(Object.assign(G.createGame(createRng(1)), { started: true })));
  assert.ok(parseGame(JSON.stringify(good)));
  for (const bad of [{ colors: '012' }, { colors: '9'.repeat(80) }, { timeLeft: 0 }, { timeLeft: 1e9 }, { score: -1 }, { chain: 'x' }]) {
    assert.equal(parseGame(JSON.stringify({ ...good, ...bad })), null);
  }
  for (const raw of [null, '', '{', 'null', '[]']) assert.equal(parseGame(raw), null);
});

test('Relax: ไม่จับเวลา ไม่มีคอมโบและโบนัสเวลา จิ้มพลาดไม่เสียอะไร จบเมื่อครบจำนวนครั้ง', () => {
  const rng = createRng(3);
  const g = G.createGame(rng, 'relax');
  let score = 0;
  for (let k = 0; k < 50; k++) {
    assert.equal(g.over, false);
    const single = g.grid.findIndex((_, i) => G.groupAt(g.grid, i).length === 1);
    if (single >= 0) { assert.equal(G.tap(g, single, rng).lostMs, 0); assert.equal(g.movesLeft, 50 - k); }
    assert.equal(G.tick(g, 600_000), false);
    const i = g.grid.findIndex((_, n) => G.groupAt(g.grid, n).length > 1);
    const size = G.groupAt(g.grid, i).length;
    const r = G.tap(g, i, rng);
    assert.deepEqual([r.multiplier, r.bonusMs, r.points], [1, 0, G.groupPoints(size)]);
    score += r.points;
  }
  assert.equal(g.over, true); assert.equal(g.score, score); assert.equal(g.timeLeft, G.START_MS);
  assert.equal(G.tap(g, 0, rng).kind, 'ignored');
});

test('บันทึกเกม Relax ได้ และเกมที่บันทึกจากรุ่นก่อนยังเปิดได้', () => {
  const g = Object.assign(G.createGame(createRng(1), 'relax'), { movesLeft: 12 });
  const back = parseGame(serializeGame(g));
  assert.deepEqual([back.mode, back.movesLeft], ['relax', 12]);
  for (const movesLeft of [0, 51, 1.5, 'x']) assert.equal(parseGame(JSON.stringify({ ...JSON.parse(serializeGame(g)), movesLeft })), null);
  const { moves, ...firstRelax } = JSON.parse(serializeGame(g));
  assert.equal(parseGame(JSON.stringify(firstRelax)).moves, 50);
  assert.equal(parseGame(JSON.stringify({ ...firstRelax, moves: 70 })), null);
  const long = parseGame(serializeGame(G.createGame(createRng(1), 'relax', 200)));
  assert.deepEqual([long.moves, long.movesLeft], [200, 200]);
  const { mode, movesLeft, ...old } = JSON.parse(serializeGame(G.createGame(createRng(1))));
  assert.equal(parseGame(JSON.stringify(old)).mode, 'competitive');
});

test('หากลุ่มใหญ่สุดบนกระดานได้ถูกทั้งขนาดและสี', () => {
  const g = board({ 0: 3, 1: 3, 2: 3, 40: 4, 41: 4, 48: 4, 49: 4, 57: 4 });
  assert.deepEqual(G.biggestGroup(g.grid), { size: 5, color: 4 });
});

test('กระดานประจำวัน: วันเดียวกันเล่นเหมือนกันได้ผลเท่ากัน คนละวันได้คนละกระดาน', () => {
  const run = (day, seed) => { const g = G.createGame(createRng(seed), 'relax', 50, day); return [D.botPlay(g, 1, 25), g.grid.map((s) => s.color).join('')]; };
  assert.deepEqual(run('2026-12-25', 1), run('2026-12-25', 999));
  assert.notDeepEqual(run('2026-12-25', 1), run('2026-12-26', 1));
});

test('กระดานประจำวัน: หินในคอลัมน์มาตามคิวเดิมไม่ว่าจะจิ้มลำดับไหน และทุกวันในสองปีเล่นได้', () => {
  const rng = createRng(4);
  const day = '2026-12-25';
  const g = G.createGame(rng, 'relax', 50, day);
  const dropped = Array(G.COLS).fill(0);
  while (!g.over) {
    const options = g.grid.map((_, i) => i).filter((i) => G.groupAt(g.grid, i).length > 1);
    const i = options[Math.floor(rng() * options.length)];
    for (const at of G.groupAt(g.grid, i)) dropped[at % G.COLS]++;
    assert.equal(G.tap(g, i, rng).reshuffled, false);
  }
  assert.deepEqual(g.daily.drawn, dropped.map((n) => n + G.ROWS));
  // เม็ดบนสุดต้องเป็นเม็ดล่าสุดของคิวเสมอ
  for (let c = 0; c < G.COLS; c++) assert.equal(g.grid[c].color, G.dailyColor(day, c, g.daily.drawn[c] - 1));
  for (let k = 0, d = day; k < 730; k++, d = D.addDays(d, 1)) assert.ok(G.hasMove(G.createGame(rng, 'relax', 50, d).grid), d);
});

test('กระดานประจำวัน: หยุดกลางคันแล้วเล่นต่อ หินที่ร่วงมายังเหมือนเดิม', () => {
  const a = G.createGame(createRng(1), 'relax', 50, '2026-12-25');
  const move = (g) => G.tap(g, g.grid.findIndex((_, i) => G.groupAt(g.grid, i).length > 1), createRng(1));
  for (let k = 0; k < 10; k++) move(a);
  const b = parseGame(serializeGame(a));
  for (let k = 0; k < 40; k++) { move(a); move(b); }
  assert.equal(a.score, b.score); assert.equal(b.over, true);
  const raw = JSON.parse(serializeGame(G.createGame(createRng(1), 'relax', 50, '2026-12-25')));
  for (const daily of [{ day: 'x', drawn: raw.daily.drawn }, { day: '2026-12-25', drawn: [1] }]) assert.equal(parseGame(JSON.stringify({ ...raw, daily })), null);
});

test('ดาว วันติดต่อกัน และสมุดรายวัน', () => {
  const t = D.dailyTargets('2026-12-25');
  assert.ok(t[0] > 0 && t[0] < t[1] && t[1] < t[2]);
  assert.deepEqual([0, t[0], t[1], t[2]].map((s) => D.starsFor(s, '2026-12-25')), [0, 1, 2, 3]);
  let log = {};
  for (const day of ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25']) log = D.addDaily(log, day, 100, 5).log;
  assert.deepEqual(D.streaks(log, '2026-12-25'), { now: 2, longest: 3 });
  assert.equal(D.streaks(log, '2026-12-26').now, 2);
  assert.equal(D.streaks(log, '2026-12-27').now, 0);
  const again = D.addDaily(log, '2026-12-25', 50, 9);
  assert.equal(again.best, false);
  assert.deepEqual(again.log['2026-12-25'], { score: 100, group: 9, tries: 2, stars: 0, first: 100, full: 0 });
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(D.parseDaily('{"x":{},"2026-12-25":{"score":"a"},"2026-12-24":{"score":1,"group":2,"tries":1,"stars":1}}'), { '2026-12-24': { score: 1, group: 2, tries: 1, stars: 1, first: 0, full: 0 } });
  for (const raw of [null, '{', 'null', '[]']) assert.deepEqual(D.parseDaily(raw), {});
});

test('จำคะแนนรอบแรกและรอบที่ได้ 3 ดาวครั้งแรก ข้อมูลเก่าที่ไม่มีต้องไม่ถูกเดา', () => {
  const day = '2026-12-26';
  const top = D.dailyTargets(day)[2];
  let log = {};
  for (const s of [5000, top - 10, top, top + 500]) log = D.addDaily(log, day, s, 5).log;
  assert.deepEqual(log[day], { score: top + 500, group: 5, tries: 4, stars: 3, first: 5000, full: 3 });
  assert.deepEqual(D.parseDaily(JSON.stringify(log)), log);
  const old = D.parseDaily(`{"${day}":{"score":24200,"group":40,"tries":21,"stars":3}}`);
  const next = D.addDaily(old, day, top + 100, 5).log[day];
  assert.deepEqual([next.tries, next.first, next.full, next.stars], [22, 0, 0, 3]);
});

test('ค่าเฉลี่ยเก็บแค่ 10 เกมล่าสุด', () => {
  let r = parseRecords(null);
  for (let i = 1; i <= 12; i++) r = addEntry(r, { score: i, group: 2, chain: 0, at: i }).records;
  assert.deepEqual(r.recent, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(parseRecords(JSON.stringify(r)), r);
});
