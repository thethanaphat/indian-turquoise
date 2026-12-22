import { COLS, ROWS, groupAt, type Game } from '../core/game.js';
import { LOOKS, makeSprites } from './gems';

interface Falling { y: number; v: number; color: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }
interface Label { x: number; y: number; life: number; text: string; size: number; color: string }

const GRAVITY = 75; // ช่องต่อวินาทียกกำลังสอง ยิ่งมากหินยิ่งร่วงไว

/** วาดกระดานจากสถานะเกม ตรรกะเปลี่ยนทันทีที่จิ้ม ส่วนการร่วงเป็นแค่ภาพที่ไล่ตาม ผู้เล่นจึงจิ้มต่อได้เลยไม่ต้องรอ */
export class Board {
  readonly canvas = document.createElement('canvas');
  private readonly c = this.canvas.getContext('2d')!;
  private sprites: HTMLCanvasElement[] = [];
  private cell = 0; // พิกเซลจริงต่อช่อง
  private stones = new Map<number, Falling>();
  private sparks: Spark[] = [];
  private labels: Label[] = [];
  private shake = 0;
  private hover: { x: number; y: number } | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private game: Game, private readonly onTap: (index: number) => void, private readonly wake: () => void) {
    this.canvas.className = 'board';
    this.canvas.setAttribute('aria-label', 'กระดานหิน จิ้มกลุ่มหินสีเดียวกันเพื่อเก็บ');
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const i = this.hit(e);
      if (i >= 0) this.onTap(i);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.hover = { x: e.clientX, y: e.clientY };
      this.wake();
    });
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.wake(); });
    this.setGame(game);
  }

  setGame(game: Game): void {
    this.game = game;
    this.stones.clear();
    this.sparks = [];
    this.labels = [];
    this.sync();
  }

  private resize(): void {
    const cell = Math.round((this.canvas.clientWidth * Math.min(3, devicePixelRatio || 1)) / COLS);
    if (!cell || cell === this.cell) return;
    this.cell = cell;
    this.canvas.width = cell * COLS;
    this.canvas.height = cell * ROWS;
    this.sprites = makeSprites(cell);
    this.draw();
  }

  /** ให้หินที่เพิ่งเกิดเริ่มร่วงจากเหนือกระดาน เรียงต่อกันเป็นตั้ง */
  private sync(): void {
    const alive = new Set<number>();
    for (let col = 0; col < COLS; col++) {
      let fresh = 0;
      for (let r = 0; r < ROWS; r++) if (!this.stones.has(this.game.grid[r * COLS + col].id)) fresh++;
      for (let r = 0; r < ROWS; r++) {
        const s = this.game.grid[r * COLS + col];
        alive.add(s.id);
        if (!this.stones.has(s.id)) this.stones.set(s.id, { y: this.calm.matches ? r : r - fresh, v: 0, color: s.color });
      }
    }
    for (const id of this.stones.keys()) if (!alive.has(id)) this.stones.delete(id);
  }

  /** หาจากตำแหน่งที่ตาเห็น ไม่ใช่ตำแหน่งในตรรกะ จิ้มหินที่ยังร่วงอยู่ก็ได้เม็ดที่ตั้งใจ */
  private hit(at: { clientX: number; clientY: number }): number {
    const box = this.canvas.getBoundingClientRect();
    const x = Math.floor(((at.clientX - box.left) / box.width) * COLS);
    const y = ((at.clientY - box.top) / box.height) * ROWS;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return -1;
    let best = -1;
    let gap = 0.75;
    for (let r = 0; r < ROWS; r++) {
      const i = r * COLS + x;
      const d = Math.abs((this.stones.get(this.game.grid[i].id)?.y ?? r) + 0.5 - y);
      if (d < gap) { gap = d; best = i; }
    }
    return best;
  }

  /** ตำแหน่งหินที่กำลังจะถูกเก็บ ต้องจดก่อนตรรกะเปลี่ยน */
  spots(index: number): { x: number; y: number }[] {
    return groupAt(this.game.grid, index).map((i) => ({
      x: (i % COLS) + 0.5,
      y: (this.stones.get(this.game.grid[i].id)?.y ?? Math.floor(i / COLS)) + 0.5,
    }));
  }

  cleared(spots: { x: number; y: number }[], color: number, text: string): void {
    this.sync();
    const n = spots.length;
    const colors = [LOOKS[color].base, LOOKS[color].light];
    if (!this.calm.matches) {
      for (const s of spots) {
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * Math.PI * 2;
          const v = 1.5 + Math.random() * 4;
          this.sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 0.5 + Math.random() * 0.2, color: colors[k % 2], r: 0.06 + Math.random() * 0.08 });
        }
      }
      if (n >= 7) this.shake = Math.min(1, n / 15);
    }
    const x = spots.reduce((t, s) => t + s.x, 0) / n;
    const y = spots.reduce((t, s) => t + s.y, 0) / n;
    this.label(x, y, text, Math.min(1.3, 0.5 + n * 0.06), '#fff8e6');
  }

  label(x: number, y: number, text: string, size: number, color: string): void {
    this.labels.push({ x: Math.min(COLS - 1.3, Math.max(1.3, x)), y: Math.max(1, y), life: 0.9, text, size, color });
  }

  miss(index: number): void {
    const at = this.spots(index)[0];
    this.label(at.x, at.y, '−1 วิ', 0.55, '#ff9d85');
    if (!this.calm.matches) this.shake = 0.35;
  }

  /** ขยับภาพ คืน true ถ้ายังมีอะไรเคลื่อนไหวอยู่ */
  animate(dt: number): boolean {
    let moving = false;
    // ไล่จากล่างขึ้นบน เม็ดบนที่ร่วงมาก่อนจะเร็วกว่า ต้องไม่แซงทับเม็ดที่อยู่ใต้มัน
    for (let i = this.game.grid.length - 1; i >= 0; i--) {
      const f = this.stones.get(this.game.grid[i].id)!;
      const target = Math.floor(i / COLS);
      if (f.y >= target) continue;
      const below = i + COLS < this.game.grid.length ? this.stones.get(this.game.grid[i + COLS].id)! : null;
      const floor = below ? Math.min(target, below.y - 1) : target;
      f.v += GRAVITY * dt;
      f.y += f.v * dt;
      if (f.y >= floor) {
        f.y = floor;
        f.v = floor === target ? 0 : below!.v;
      }
      moving = true;
    }
    for (const p of this.sparks) {
      p.vy += 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    for (const l of this.labels) {
      l.y -= dt * 1.1;
      l.life -= dt;
    }
    this.sparks = this.sparks.filter((p) => p.life > 0);
    this.labels = this.labels.filter((l) => l.life > 0);
    this.shake = Math.max(0, this.shake - dt * 4);
    return moving || this.sparks.length > 0 || this.labels.length > 0 || this.shake > 0;
  }

  draw(): void {
    const { c, cell } = this;
    if (!cell) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.shake) c.translate((Math.random() - 0.5) * this.shake * cell * 0.16, (Math.random() - 0.5) * this.shake * cell * 0.16);

    const over = this.hover ? this.hit({ clientX: this.hover.x, clientY: this.hover.y }) : -1;
    const group = over >= 0 ? groupAt(this.game.grid, over) : [];
    const lit = new Set(group.length > 1 ? group : []);
    this.canvas.style.cursor = lit.size ? 'pointer' : 'default';

    this.game.grid.forEach((s, i) => {
      const x = (i % COLS) * cell;
      const y = this.stones.get(s.id)!.y * cell;
      if (lit.has(i)) {
        c.fillStyle = 'rgba(255,244,214,.3)';
        c.fillRect(x, y, cell, cell);
      }
      c.drawImage(this.sprites[s.color], x, y);
    });
    for (const p of this.sparks) {
      c.globalAlpha = Math.min(1, p.life * 3);
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x * cell, p.y * cell, p.r * cell, 0, Math.PI * 2);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const l of this.labels) {
      c.globalAlpha = Math.min(1, l.life * 2.5);
      c.font = `800 ${l.size * cell}px -apple-system, "Thonburi", "Noto Sans Thai", sans-serif`;
      c.lineWidth = cell * 0.14;
      c.strokeStyle = '#231510';
      c.strokeText(l.text, l.x * cell, l.y * cell);
      c.fillStyle = l.color;
      c.fillText(l.text, l.x * cell, l.y * cell);
    }
    c.globalAlpha = 1;
  }
}
