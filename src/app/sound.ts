// เสียงเก็บหินสังเคราะห์สดด้วย Web Audio จึงไล่ระดับเสียงตามคอมโบได้ · เพลงอยู่ใน music.ts
import { Music, type Song } from './music';

let ctx: AudioContext | null = null;
let master: AudioNode | null = null;
let music: Music | null = null;
let muted = false;
let musicVolume = 0;
let song: Song = 'relax';

export const setMuted = (value: boolean) => { muted = value; };

/** 0 = ปิดเพลง */
export function setMusic(volume: number, next: Song = song): void {
  musicVolume = volume;
  song = next;
  if (volume > 0) music?.play(volume, song);
  else music?.stop();
}

/** เกมใหม่เริ่มต้นเพลงใหม่ ดนตรีจะไต่ขึ้นพร้อมเกม */
export const restartMusic = () => { if (musicVolume > 0) music?.start(song); };
/** ช่วงใกล้หมดเวลา เพลงเร่งขึ้น */
export const setUrgent = (urgent: boolean) => { if (music) music.urgent = urgent; };

/** ออกจากแอปแล้วต้องเงียบสนิท ไม่ใช่เล่นเพลงต่ออยู่เบื้องหลัง */
export const sleep = () => { void ctx?.suspend().catch(() => {}); };

/** ต้องเรียกจากการแตะของผู้ใช้ iOS ถึงจะยอมให้มีเสียง */
export function unlock(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      // กันเสียงแตกเมื่อเพลงกับเสียงเก็บหินหลายชุดดังซ้อนกัน
      master = ctx.createDynamicsCompressor();
      master.connect(ctx.destination);
      music = new Music(ctx, master);
      setMusic(musicVolume);
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  } catch {
    // ไม่มีเสียงก็เล่นได้
  }
}

function note(freq: number, delay: number, length: number, volume: number, type: OscillatorType = 'sine'): void {
  if (!ctx || !master || muted || ctx.state !== 'running') return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + length);
}

// บันไดเสียงห้าเสียง โน้ตไหนต่อโน้ตไหนก็ไม่เพี้ยน
const SCALE = [0, 3, 5, 7, 10];
const pitch = (step: number) => 330 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);

export function playClear(size: number, chain: number): void {
  const base = Math.min(chain, 9);
  const count = Math.min(5, Math.ceil(size / 2));
  for (let i = 0; i < count; i++) {
    note(pitch(base + i), i * 0.035, 0.22, 0.13);
    note(pitch(base + i) * 2.76, i * 0.035, 0.07, 0.04); // เสียงกรุ๊งกริ๊งแบบหินกระทบกัน
  }
}
export const playMiss = () => note(130, 0, 0.13, 0.12, 'triangle');
export const playBonus = () => [880, 1109, 1319].forEach((f, i) => note(f, 0.08 + i * 0.06, 0.25, 0.08));
export const playTick = () => note(990, 0, 0.05, 0.05, 'square');
export const playOver = () => [523, 440, 349, 262].forEach((f, i) => note(f, i * 0.13, 0.4, 0.12, 'triangle'));
