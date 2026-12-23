import type { Game, Mode } from '../core/game.js';
import { parseRecords, type Records } from '../core/records.js';
import { parseGame, serializeGame } from '../core/save.js';

// โหมดแข่งเวลาใช้คีย์เดิม สถิติที่เล่นมาแล้วต้องอยู่ครบ
const RECORDS: Record<Mode, string> = { competitive: 'indian-turquoise:records:v2', relax: 'indian-turquoise:records-relax:v1' };
// สถิติรุ่นแรกได้มาตอนโบนัสเวลาเยอะกว่า เทียบกับกติกาใหม่ไม่ได้ อ.ใหม่ ให้ล้างแล้วเริ่มนับใหม่
const OLD_RECORDS = 'indian-turquoise:records:v1';
const GAME: Record<Mode, string> = { competitive: 'indian-turquoise:game:v1', relax: 'indian-turquoise:game-relax:v1' };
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

export function loadRecords(mode: Mode): Records {
  write(OLD_RECORDS, null);
  return parseRecords(read(RECORDS[mode]));
}
export const saveRecords = (mode: Mode, records: Records) => write(RECORDS[mode], JSON.stringify(records));
export function loadGame(mode: Mode): Game | null {
  const game = parseGame(read(GAME[mode]));
  return game?.mode === mode ? game : null;
}
export const saveGame = (mode: Mode, game: Game | null) => write(GAME[mode], game && serializeGame(game));
export const loadMuted = (): boolean => read(MUTED) === '1';
export const saveMuted = (muted: boolean) => write(MUTED, muted ? '1' : '0');
export const loadMusic = (): boolean => read(MUSIC_OFF) !== '1';
export const saveMusic = (on: boolean) => write(MUSIC_OFF, on ? '0' : '1');
