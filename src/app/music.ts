// เพลงพื้นหลังแต่งและสังเคราะห์สดทั้งหมด ไม่มีไฟล์เพลง จึงไม่มีเรื่องลิขสิทธิ์และไม่เปลืองเน็ต
// ใช้บันไดเสียง E ไมเนอร์ห้าเสียง ชุดเดียวกับเสียงเก็บหิน เล่นทับกันแล้วจึงกลมกลืนเสมอ
const SCALE = [0, 3, 5, 7, 10];
const E4 = 329.63;
const degree = (d: number) => E4 * 2 ** ((SCALE[d % 5] + 12 * Math.floor(d / 5)) / 12);

const STEP = 60 / 84 / 2; // โน้ตเขบ็ตหนึ่งชั้นที่ 84 จังหวะต่อนาที
const _ = -1;
const MELODY = [
  0, _, 2, _, 3, _, 2, _, 4, _, 3, _, 2, _, _, _,
  1, _, 2, _, 3, _, 4, _, 3, _, _, 2, 1, _, _, _,
  5, _, 4, _, 3, _, 4, _, 5, _, 6, _, 4, _, _, _,
  3, _, 4, 3, 2, _, 1, _, 0, _, _, _, _, _, _, _,
];
// รากคอร์ดห้องละตัว: E E G D E G A E (ช่วงเสียงกลาง เพราะลำโพงมือถือไม่ออกเสียงต่ำ)
const ROOTS = [164.81, 164.81, 196, 146.83, 164.81, 196, 220, 164.81];

function tone(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, attack: number, length: number, volume: number, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.01);
}

/** วางโน้ตของจังหวะที่ step แยกออกมาเพื่อเรนเดอร์ตรวจระดับเสียงได้โดยไม่ต้องเล่นจริง */
export function scheduleStep(ctx: BaseAudioContext, out: AudioNode, step: number, at: number): void {
  const pass = Math.floor(step / 64) % 4;
  const s = step % 64;
  const beat = s % 8;
  const root = ROOTS[Math.floor(s / 8)];
  if (beat === 0) {
    tone(ctx, out, at, root, 0.5, STEP * 9, 0.09);
    tone(ctx, out, at, root * 1.5, 0.7, STEP * 9, 0.045);
  }
  // คาลิมบาคลอ
  const arp = [1, 0, 0, 1.5, 2, 0, 1.5, 0][beat];
  if (arp) {
    tone(ctx, out, at, root * arp, 0.004, 0.7, 0.1);
    tone(ctx, out, at, root * arp * 3, 0.002, 0.12, 0.022);
  }
  // กลองมือเบา ๆ
  if (beat === 0 || beat === 5) tone(ctx, out, at, beat ? 120 : 95, 0.003, 0.16, 0.13, 'triangle');
  // ทำนองแบบขลุ่ย เว้นรอบที่สามไว้ให้หูพัก ฟังวนนาน ๆ จะได้ไม่เบื่อ
  const note = MELODY[s];
  if (note >= 0 && pass !== 2) {
    const freq = degree(note);
    tone(ctx, out, at, freq, 0.05, STEP * 2.6, 0.085, 'triangle');
    tone(ctx, out, at + 0.01, freq * 2, 0.06, STEP * 1.6, 0.014);
  }
}

export class Music {
  private timer = 0;
  private step = 0;
  private next = 0;
  private readonly out: GainNode;

  constructor(private readonly ctx: AudioContext, to: AudioNode) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
  }

  play(volume: number): void {
    this.out.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.25);
    if (this.timer) return;
    this.next = this.ctx.currentTime + 0.1;
    // วางโน้ตล่วงหน้าตามนาฬิกาเสียง จังหวะจึงไม่แกว่งแม้ภาพกระตุก
    this.timer = window.setInterval(() => {
      if (this.ctx.state !== 'running') return;
      // เครื่องหลับไปนาน ให้ต่อจากปัจจุบัน ไม่ไล่เล่นโน้ตที่ค้างรวดเดียว
      if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
      while (this.next < this.ctx.currentTime + 0.4) {
        scheduleStep(this.ctx, this.out, this.step++, this.next);
        this.next += STEP;
      }
    }, 100);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }
}
