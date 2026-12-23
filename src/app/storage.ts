import { RELAX_LEVELS, type Game, type Level, type Mode } from '../core/game.js';
import { parseRecords, type Records } from '../core/records.js';
import { parseGame, serializeGame } from '../core/save.js';

// โหมดแข่งเวลาใช้คีย์เดิม สถิติที่เล่นมาแล้วต้องอยู่ครบ
// Relax แยกตามจำนวนครั้ง เพราะคะแนนต่างระดับเทียบกันไม่ได้ (ระดับ 50 ใช้คีย์เดิมที่มีมาก่อน)
export type Track = 'competitive' | `relax${Level}`;
export const trackOf = (mode: Mode, level: Level): Track => (mode === 'relax' ? `relax${level}` : mode);
const RECORDS: Record<Track, string> = {
  competitive: 'indian-turquoise:records:v2',
  relax50: 'indian-turquoise:records-relax:v1',
  relax100: 'indian-turquoise:records-relax-100:v1',
  relax200: 'indian-turquoise:records-relax-200:v1',
};
// สถิติรุ่นแรกได้มาตอนโบนัสเวลาเยอะกว่า เทียบกับกติกาใหม่ไม่ได้ อ.ใหม่ ให้ล้างแล้วเริ่มนับใหม่
const OLD_RECORDS = 'indian-turquoise:records:v1';
const GAME: Record<Track, string> = {
  competitive: 'indian-turquoise:game:v1',
  relax50: 'indian-turquoise:game-relax:v1',
  relax100: 'indian-turquoise:game-relax-100:v1',
  relax200: 'indian-turquoise:game-relax-200:v1',
};
const LEVEL = 'indian-turquoise:relax-level:v1';
const MUTED = 'indian-turquoise:muted:v1';
const MUSIC_OFF = 'indian-turquoise:music-off:v1';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    // Safari โหมดส่วนตัวบางรุ่นโยน error ตอนแตะ localStorage เล่นได้แต่ไม่จำ
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // เขียนไม่ได้ก็ไม่เป็นไร เกมยังเล่นได้ปกติ
  }
}

export function loadRecords(track: Track): Records {
  write(OLD_RECORDS, null);
  return parseRecords(read(RECORDS[track]));
}
export const saveRecords = (track: Track, records: Records) => write(RECORDS[track], JSON.stringify(records));
export function loadGame(track: Track): Game | null {
  const game = parseGame(read(GAME[track]));
  return game && trackOf(game.mode, game.moves) === track ? game : null;
}
export const saveGame = (track: Track, game: Game | null) => write(GAME[track], game && serializeGame(game));
export const loadLevel = (): Level => RELAX_LEVELS.find((n) => String(n) === read(LEVEL)) ?? 50;
export const saveLevel = (level: Level) => write(LEVEL, String(level));
export const loadMuted = (): boolean => read(MUTED) === '1';
export const saveMuted = (muted: boolean) => write(MUTED, muted ? '1' : '0');
export const loadMusic = (): boolean => read(MUSIC_OFF) !== '1';
export const saveMusic = (on: boolean) => write(MUSIC_OFF, on ? '0' : '1');
