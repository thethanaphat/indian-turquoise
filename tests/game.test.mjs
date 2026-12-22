import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../.test-build/core/game.js';
import { createRng } from '../.test-build/core/rng.js';
import { addEntry, parseRecords } from '../.test-build/core/records.js';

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
  assert.equal(r.bonusMs, 3000); assert.equal(g.timeLeft, 23_000);
  G.tick(g, G.COMBO_MS);
  assert.equal(g.chain, 0);
});

test('กลุ่มใหญ่ได้เวลาเพิ่ม, โบนัสลดลงตามเวลา, ไม่เกินเพดาน', () => {
  assert.ok(G.timeBonus(15, 1, 0) > G.timeBonus(10, 1, 0));
  assert.equal(G.timeBonus(6, 1, 0), 0);
  assert.equal(G.timeBonus(10, 1, G.BONUS_HALF_LIFE_MS), 2000);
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
  assert.deepEqual(parseRecords('{พัง'), { games: 0, top: [] });
  assert.deepEqual(parseRecords('null'), { games: 0, top: [] });
  assert.equal(parseRecords('{"top":[null,{"score":"x"}]}').top.length, 0);
  let rec = parseRecords(null);
  for (const score of [10, 50, 30, 20, 40]) rec = addEntry(rec, { score, group: 2, chain: 1, at: 1 }).records;
  assert.equal(addEntry(rec, { score: 60, group: 2, chain: 1, at: 1 }).rank, 0);
  assert.equal(addEntry(rec, { score: 5, group: 2, chain: 1, at: 1 }).rank, -1);
  assert.equal(rec.top[0].score, 50); assert.equal(rec.games, 5);
});
