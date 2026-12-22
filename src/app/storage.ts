import { parseRecords, type Records } from '../core/records.js';

const RECORDS = 'indian-turquoise:records:v1';
const MUTED = 'indian-turquoise:muted:v1';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    // Safari โหมดส่วนตัวบางรุ่นโยน error ตอนแตะ localStorage เล่นได้แต่ไม่จำ
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // เขียนไม่ได้ก็ไม่เป็นไร เกมยังเล่นได้ปกติ
  }
}

export const loadRecords = (): Records => parseRecords(read(RECORDS));
export const saveRecords = (records: Records) => write(RECORDS, JSON.stringify(records));
export const loadMuted = (): boolean => read(MUTED) === '1';
export const saveMuted = (muted: boolean) => write(MUTED, muted ? '1' : '0');
