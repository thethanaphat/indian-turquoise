// เพลงพื้นหลังสองเพลง แต่งเองและเล่นสดจากโน้ต ใช้เสียงเปียโนจริง (เครดิตใน piano/CREDITS.md)
// ทั้งคู่อยู่ในคีย์ G เมเจอร์/E ไมเนอร์ โน้ตเดียวกับเสียงเก็บหิน เล่นทับกันแล้วจึงไม่กัดกัน
export type Song = 'relax' | 'competitive';

const _ = 0;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// ---------- Relax: เปียโนเดี่ยว 66 จังหวะต่อนาที ----------
// มือซ้าย: เบส คู่ห้า และตัวบน กระจายทีละเสียง
const G = [43, 50, 59, 62], DF = [42, 50, 57, 62], Em = [40, 47, 55, 62], C = [48, 55, 59, 64];
const D = [50, 57, 62, 66], Bm = [47, 54, 57, 62], Am = [45, 52, 55, 60], GB = [47, 50, 55, 62];
const LEFT = [G, DF, Em, C, G, DF, C, D, Em, Bm, C, G, Am, GB, C, D];
const LEFT_ORDER = [0, 1, 2, 3, -1, 2, 1, -1];
const RIGHT = [
  71, _, _, 74, _, _, 71, _, 69, _, _, _, 66, _, _, _,
  67, _, _, 71, _, _, 74, _, 76, _, _, _, 74, _, 71, _,
  71, _, _, 74, _, _, 79, _, 78, _, _, _, 74, _, _, _,
  76, _, 74, _, 71, _, 67, _, 69, _, _, _, _, _, _, _,
  79, _, _, 78, _, _, 76, _, 74, _, _, _, 71, _, _, _,
  76, _, _, 74, _, _, 71, _, 74, _, _, _, _, _, _, _,
  72, _, _, 76, _, _, 74, _, 71, _, _, 74, _, _, _, _,
  72, _, 71, _, 67, _, 64, _, 69, _, _, _, _, _, _, _,
];

// ---------- Competitive: เปียโนเฮาส์ 128 จังหวะต่อนาที ----------
const CHORDS = [[52, 59, 64, 67], [48, 60, 64, 67], [55, 59, 62, 67], [50, 57, 62, 66]]; // Em C G D
const BASS = [28, 24, 31, 26].map((n) => n + 12);
const STAB = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];
const BASS_LINE = [1, 0, 1, 2, 0, 0, 1, 0, 1, 0, 2, 1, 0, 0, 1, 0]; // 2 = สูงขึ้นหนึ่งช่วงเสียง
const HOOK = [
  71, _, 74, 76, _, 74, 71, _, 67, _, 69, 71, _, 69, 67, _,
  71, _, 74, 76, _, 79, 76, _, 74, _, 71, 69, _, 71, _, _,
];

const STEP: Record<Song, number> = { relax: 60 / 66 / 2, competitive: 60 / 128 / 4 };

const SAMPLES = import.meta.glob<string>('./piano/*.mp3', { eager: true, query: '?url', import: 'default' });

export async function loadPiano(ctx: BaseAudioContext): Promise<Map<number, AudioBuffer>> {
  const pairs = await Promise.all(Object.entries(SAMPLES).map(async ([path, url]) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`โหลดเสียงเปียโนไม่ได้: ${response.status}`);
    return [Number(path.match(/(\d+)\.mp3$/)![1]), await ctx.decodeAudioData(await response.arrayBuffer())] as const;
  }));
  return new Map(pairs);
}

const textures = new WeakMap<BaseAudioContext, { noise: AudioBuffer; tail: AudioBuffer }>();

/** สร้างครั้งเดียวแล้วใช้ซ้ำ ถ้าทำใหม่ทุกเกมมือถือจะสะดุดตอนกดเริ่ม */
function texturesFor(ctx: BaseAudioContext): { noise: AudioBuffer; tail: AudioBuffer } {
  const ready = textures.get(ctx);
  if (ready) return ready;
  const rate = ctx.sampleRate;
  const noise = ctx.createBuffer(1, rate, rate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  // เสียงก้องห้อง: เสียงซ่าที่ค่อย ๆ จางและทึบลง เหมือนเสียงสะท้อนผนังไม้
  const tail = ctx.createBuffer(2, Math.round(rate * 2.4), rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = tail.getChannelData(ch);
    let soft = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.42 * t);
      d[i] = soft * (1 - t) ** 3;
    }
  }
  const made = { noise, tail };
  textures.set(ctx, made);
  return made;
}

/** วงดนตรี: รับจังหวะที่ แล้ววางโน้ตลงไป ใช้ได้ทั้งเล่นจริงและเรนเดอร์ตรวจแบบออฟไลน์ */
export class Band {
  piano: Map<number, AudioBuffer> | null = null;
  private readonly noise: AudioBuffer;
  private readonly room: ConvolverNode;
  private readonly echo: DelayNode;

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) {
    const { noise, tail } = texturesFor(ctx);
    this.noise = noise;
    this.room = ctx.createConvolver();
    this.room.buffer = tail;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    this.room.connect(wet).connect(out);
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = STEP.competitive * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    this.echo.connect(feedback).connect(this.echo);
    feedback.connect(out);
  }

  private key(midi: number, at: number, volume: number, length: number, bright: number, wet: boolean): void {
    if (!this.piano) return;
    const root = [...this.piano.keys()].reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const src = this.ctx.createBufferSource();
    src.buffer = this.piano.get(root)!;
    src.playbackRate.value = 2 ** ((midi - root) / 12);
    // กดเบาเสียงเปียโนจะทึบลงด้วย ไม่ใช่แค่ค่อยลง
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = bright;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.setTargetAtTime(0, at + length, 0.25);
    src.connect(tone).connect(gain).connect(this.out);
    if (wet) gain.connect(this.room);
    src.start(at);
    src.stop(at + length + 1.5);
  }

  private hit(at: number, volume: number, length: number, type: BiquadFilterType, freq: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(this.out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + length);
  }

  private kick(at: number): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(170, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.11);
    gain.gain.setValueAtTime(0.55, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    osc.connect(gain).connect(this.out);
    osc.start(at);
    osc.stop(at + 0.25);
    this.hit(at, 0.12, 0.012, 'highpass', 2500); // หัวเสียงกระทบ ลำโพงมือถือไม่ออกเบสก็ยังได้ยินจังหวะ
  }

  private synth(midi: number, at: number, volume: number, length: number, from: number, to: number, type: OscillatorType, echo: boolean): void {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz(midi);
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(filter).connect(gain).connect(this.out);
    if (echo) gain.connect(this.echo);
    osc.start(at);
    osc.stop(at + length + 0.01);
  }

  play(song: Song, step: number, at: number): void {
    if (song === 'relax') this.relax(step, at);
    else this.competitive(step, at);
  }

  private relax(step: number, at: number): void {
    const beat = step % 8;
    const s = step % 128;
    const pass = Math.floor(step / 128) % 3;
    // คนเล่นจริงไม่ลงตรงเป๊ะและไม่หนักเท่ากันทุกนิ้ว
    const human = () => at + Math.random() * 0.016;
    const chord = LEFT[Math.floor(s / 8)];
    const finger = LEFT_ORDER[beat];
    if (finger >= 0) this.key(chord[finger], human(), (beat === 0 ? 0.4 : 0.24) + Math.random() * 0.04, beat === 0 ? 3.4 : 2.2, beat === 0 ? 1500 : 1900, true);
    // รอบกลางเหลือแค่โน้ตต้นห้อง ให้หูได้พักก่อนทำนองกลับมา
    const note = RIGHT[s];
    if (note && (pass !== 1 || beat === 0)) {
      this.key(note, human(), 0.5 + (beat === 0 ? 0.08 : 0) + Math.random() * 0.05, 2.6, 3400, true);
      if (pass === 2 && beat === 0) this.key(note - 12, human(), 0.22, 2.4, 2200, true);
    }
  }

  private competitive(step: number, at: number): void {
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const part = Math.floor(bar / 8) % 4; // เพิ่มเครื่องดนตรีทุก 8 ห้อง (15 วิ) ให้รู้สึกไต่ขึ้นตลอดเกม
    const chord = CHORDS[bar % 4];
    if (s % 4 === 0) this.kick(at);
    if (s % 8 === 4) this.hit(at, 0.26, 0.15, 'bandpass', 1900);
    if (s % 4 === 2) this.hit(at, 0.13, 0.06, 'highpass', 8000);
    else if (part >= 1 && s % 2 === 1) this.hit(at, 0.045, 0.03, 'highpass', 9000);
    if (bar % 8 === 7 && s >= 12) this.hit(at, 0.12 + (s - 12) * 0.04, 0.09, 'bandpass', 1500); // รัวส่งเข้าท่อนใหม่
    const bass = BASS_LINE[s];
    if (bass) this.synth(BASS[bar % 4] + (bass === 2 ? 12 : 0), at, 0.24, 0.2, 1100, 220, 'sawtooth', false);
    if (STAB[s]) for (const n of chord) this.key(n, at, s === 0 ? 0.25 : 0.2, 0.2, 5200, false);
    if (part === 1 || part === 3) this.synth(chord[1 + (step % 3)] + 12, at, 0.04, 0.13, 3200, 900, 'sawtooth', true);
    if (part >= 2 && s % 2 === 0) {
      const note = HOOK[(step % 64) / 2];
      if (note) this.synth(note, at, 0.085, 0.26, 3800, 1100, 'square', true);
    }
  }
}

/** ตัวคุมเพลงตอนเล่นจริง: เปลี่ยนเพลง เร่งจังหวะ เปิดปิด */
export class Music {
  private timer = 0;
  private step = 0;
  private next = 0;
  private song: Song = 'relax';
  private bus: GainNode;
  private band: Band;
  private piano: Map<number, AudioBuffer> | null = null;
  private loading = false;
  private volume = 0;
  urgent = false;

  constructor(private readonly ctx: AudioContext, private readonly to: AudioNode) {
    [this.bus, this.band] = this.stage();
  }

  private stage(): [GainNode, Band] {
    const bus = this.ctx.createGain();
    bus.gain.value = 0;
    bus.connect(this.to);
    const band = new Band(this.ctx, bus);
    band.piano = this.piano;
    return [bus, band];
  }

  /** โหลดเมื่อเปิดเพลงจริงเท่านั้น คนปิดเพลงไม่เสียเน็ต ถ้าพลาดจะลองใหม่ครั้งหน้า */
  private load(): void {
    if (this.piano || this.loading) return;
    this.loading = true;
    loadPiano(this.ctx)
      .then((piano) => { this.piano = this.band.piano = piano; })
      .catch(() => {})
      .finally(() => { this.loading = false; });
  }

  play(volume: number, song: Song): void {
    this.load();
    if (song !== this.song) this.start(song);
    this.volume = volume;
    this.bus.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.2);
    if (this.timer) return;
    this.next = this.ctx.currentTime + 0.1;
    // วางโน้ตล่วงหน้าตามนาฬิกาเสียง จังหวะจึงไม่แกว่งแม้ภาพกระตุก
    this.timer = window.setInterval(() => this.fill(), 80);
  }

  private fill(): void {
    if (this.ctx.state !== 'running') return;
    // Relax มีแต่เปียโน รอโหลดเสร็จก่อน จะได้เริ่มที่ต้นเพลง
    if (this.song === 'relax' && !this.piano) return;
    // เครื่องหลับไปนาน ให้ต่อจากปัจจุบัน ไม่ไล่เล่นโน้ตที่ค้างรวดเดียว
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.3) {
      this.band.play(this.song, this.step++, this.next);
      this.next += STEP[this.song] / (this.song === 'competitive' && this.urgent ? 1.14 : 1);
    }
  }

  /** ขึ้นต้นเพลงใหม่ โดยปล่อยเพลงเก่าจางไปบนรางของมันเอง */
  start(song: Song): void {
    const old = this.bus;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    setTimeout(() => old.disconnect(), 1500);
    [this.bus, this.band] = this.stage();
    this.song = song;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.12;
    if (this.timer) this.bus.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }
}
