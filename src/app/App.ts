import { COMBO_MS, COMBO_TIME_EVERY, MAX_MS, createGame, multiplierFor, tap, tick, type Game } from '../core/game.js';
import { addEntry, type Records } from '../core/records.js';
import { Board } from './board';
import * as sound from './sound';
import { loadMuted, loadRecords, saveMuted, saveRecords } from './storage';

type Screen = 'home' | 'playing' | 'paused' | 'over';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const secs = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 1 : 0)}`;

export class App {
  game: Game;
  screen: Screen = 'home';
  private readonly board: Board;
  private records: Records = loadRecords();
  private muted = loadMuted();
  private last = 0;
  private frame = 0;
  private shownScore = 0;
  private lastSecond = 0;
  private readonly el: Record<'score' | 'best' | 'time' | 'bar' | 'mult' | 'combo' | 'dots' | 'overlay' | 'bonus' | 'pause' | 'mute' | 'stage', HTMLElement>;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <main class="shell">
        <div class="panel"><header class="hud">
          <div class="stat"><span>คะแนน</span><strong data-el="score">0</strong><small>ดีสุด <b data-el="best">0</b></small></div>
          <div class="clock"><strong data-el="time">60</strong><em data-el="bonus" aria-live="polite"></em></div>
          <div class="tools">
            <button data-el="mute" data-act="mute"></button>
            <button data-el="pause" data-act="pause" aria-label="พัก">❚❚</button>
          </div>
        </header>
        <div class="timebar"><i data-el="bar"></i></div>
        <div class="combo"><b data-el="mult">×1</b><div class="combobar"><i data-el="combo"></i></div><span class="dots" data-el="dots">${'<i></i>'.repeat(COMBO_TIME_EVERY)}</span></div></div>
        <div class="stage" data-el="stage"><section class="overlay" data-el="overlay"></section></div>
      </main>`;
    this.el = Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-el]')].map((e) => [e.dataset.el, e])) as App['el'];
    this.game = createGame(Math.random);
    this.board = new Board(this.game, (i) => this.tapStone(i), () => this.wake());
    this.el.stage.prepend(this.board.canvas);

    root.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act) this.act(act);
    });
    document.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      // ไม่ใช้ focus() ที่ปุ่ม เพราะจะมีกรอบโฟกัสค้างบนมือถือ
      if ((e.code === 'Enter' || e.code === 'Space') && !(document.activeElement instanceof HTMLButtonElement)) {
        this.el.overlay.querySelector<HTMLButtonElement>('.primary')?.click();
      } else if (e.code === 'KeyM') this.act('mute');
      else if (e.code === 'Escape' || e.code === 'KeyP') this.act(this.screen === 'paused' ? 'resume' : 'pause');
    });
    // สลับแอปหรือมีสายเข้า ให้พักเอง ไม่งั้นเวลาหมดโดยไม่ได้เล่น
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.act('pause'); });
    window.addEventListener('blur', () => this.act('pause'));

    this.setMuted(this.muted);
    this.show('home');
  }

  private act(name: string): void {
    sound.unlock();
    if (name === 'start') {
      this.game = createGame(Math.random);
      this.board.setGame(this.game);
      this.shownScore = 0;
      this.show('playing');
    } else if (name === 'pause' && this.screen === 'playing') this.show('paused');
    else if (name === 'resume' && this.screen === 'paused') this.show('playing');
    else if (name === 'home') this.show('home');
    else if (name === 'mute') this.setMuted(!this.muted);
  }

  private setMuted(muted: boolean): void {
    this.muted = muted;
    saveMuted(muted);
    sound.setMuted(muted);
    this.el.mute.textContent = muted ? '🔇' : '🔊';
    this.el.mute.setAttribute('aria-label', muted ? 'เปิดเสียง' : 'ปิดเสียง');
  }

  private tapStone(index: number): void {
    if (this.screen !== 'playing') return;
    sound.unlock();
    const spots = this.board.spots(index);
    const result = tap(this.game, index, Math.random);
    if (result.kind === 'single') {
      this.board.miss(index);
      sound.playMiss();
    } else if (result.kind === 'clear') {
      this.board.cleared(spots, result.color, `+${fmt(result.points)}`);
      sound.playClear(spots.length, result.chain);
      if (result.bonusMs >= 100) {
        this.flashBonus(`+${secs(result.bonusMs)} วิ`);
        sound.playBonus();
      }
      if (spots.length >= 7) navigator.vibrate?.(30);
    }
    this.wake();
  }

  private flashBonus(text: string): void {
    this.el.bonus.textContent = text;
    this.el.bonus.getAnimations().forEach((a) => a.cancel());
    this.el.bonus.animate(
      [{ opacity: 1, transform: 'translateY(4px) scale(1.25)' }, { opacity: 1, transform: 'none', offset: 0.3 }, { opacity: 0, transform: 'translateY(-6px)' }],
      { duration: 1200, easing: 'ease-out' },
    );
  }

  /** วาดเฉพาะตอนมีอะไรขยับ หน้าเมนูหรือตอนพักจะไม่กินแบต */
  private wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  private readonly loop = (now: number): void => {
    this.frame = 0;
    // เกมใช้เวลาจริง ส่วนภาพจำกัดก้าวไว้ หินจะได้ไม่วาร์ปเมื่อเครื่องสะดุด
    const ms = Math.max(0, now - this.last);
    this.last = now;
    if (this.screen === 'playing' && tick(this.game, ms)) this.finish();
    const moving = this.board.animate(Math.min(ms, 40) / 1000);
    this.board.draw();
    this.hud();
    if (moving || (this.screen === 'playing' && this.game.started) || this.shownScore !== this.game.score) {
      this.frame = requestAnimationFrame(this.loop);
    }
  };

  private hud(): void {
    const { game, el } = this;
    const gap = game.score - this.shownScore;
    this.shownScore = gap < 5 ? game.score : this.shownScore + gap * 0.2;
    el.score.textContent = fmt(this.shownScore);
    el.best.textContent = fmt(Math.max(this.records.top[0]?.score ?? 0, this.shownScore));
    const second = Math.ceil(game.timeLeft / 1000);
    el.time.textContent = String(second);
    const low = game.started && second <= 10;
    el.stage.parentElement!.classList.toggle('low', low);
    if (low && second !== this.lastSecond && second > 0 && this.screen === 'playing') sound.playTick();
    this.lastSecond = second;
    el.bar.style.transform = `scaleX(${game.timeLeft / MAX_MS})`;
    el.combo.style.transform = `scaleX(${game.comboLeft / COMBO_MS})`;
    const m = multiplierFor(game.chain);
    el.mult.textContent = `×${m}`;
    el.mult.dataset.level = String(m);
    const lit = game.chain ? ((game.chain - 1) % COMBO_TIME_EVERY) + 1 : 0;
    [...el.dots.children].forEach((d, i) => d.classList.toggle('on', i < lit));
  }

  private finish(): void {
    const { score, bestGroup, bestChain } = this.game;
    const { records, rank } = addEntry(this.records, { score, group: bestGroup, chain: bestChain, at: Date.now() });
    this.records = records;
    saveRecords(records);
    sound.playOver();
    this.show('over', rank);
  }

  private topList(rank = -1): string {
    if (!this.records.top.length) return '';
    return `<ol class="top">${this.records.top.map((e, i) => `<li class="${i === rank ? 'me' : ''}"><span>${i + 1}</span><b>${fmt(e.score)}</b><small>กลุ่มใหญ่สุด ${e.group}</small></li>`).join('')}</ol>`;
  }

  private show(screen: Screen, rank = -1): void {
    this.screen = screen;
    const { overlay, pause } = this.el;
    pause.hidden = screen !== 'playing';
    overlay.hidden = screen === 'playing';
    // ตอนพักต้องบังกระดานมิด ไม่งั้นกดพักเพื่อนั่งหากลุ่มใหญ่ได้
    overlay.classList.toggle('solid', screen === 'paused');
    if (screen === 'home') {
      overlay.innerHTML = `<div class="card">
        <h1>Indian Turquoise</h1>
        <ul class="how">
          <li>จิ้มหินสีเดียวกันที่ติดกัน <b>ตั้งแต่ 2 เม็ด</b></li>
          <li>เก็บทีเดียวยิ่งเยอะ คะแนนยิ่งพุ่ง</li>
          <li>เก็บ <b>7 เม็ดขึ้นไป</b> หรือต่อคอมโบ <b>ครบ 5</b> ได้เวลาเพิ่ม</li>
          <li>คอมโบนับกลุ่ม 3 เม็ดขึ้นไป ห่างกันไม่เกิน 2 วิ</li>
          <li>จิ้มเม็ดเดี่ยว เสีย 1 วิ และคอมโบขาด</li>
        </ul>
        <button class="primary" data-act="start">เริ่มเล่น</button>
        ${this.topList()}</div>`;
    } else if (screen === 'paused') {
      overlay.innerHTML = `<div class="card"><h2>พักอยู่</h2>
        <button class="primary" data-act="resume">เล่นต่อ</button>
        <button class="plain" data-act="start">เริ่มใหม่</button>
        <button class="plain" data-act="home">หน้าแรก</button></div>`;
    } else if (screen === 'over') {
      const g = this.game;
      overlay.innerHTML = `<div class="card">
        <h2>${rank === 0 ? 'สถิติใหม่!' : 'หมดเวลา'}</h2>
        <p class="final">${fmt(g.score)}</p>
        <dl><div><dt>กลุ่มใหญ่สุด</dt><dd>${g.bestGroup}</dd></div><div><dt>คอมโบสูงสุด</dt><dd>${g.bestChain}</dd></div><div><dt>เล่นได้</dt><dd>${Math.round(g.elapsed / 1000)} วิ</dd></div></dl>
        <button class="primary" data-act="start" disabled>เล่นอีกครั้ง</button>
        ${this.topList(rank)}</div>`;
      // นิ้วที่ยังจิ้มรัวอยู่ตอนหมดเวลา จะไปโดนปุ่มแล้วข้ามหน้าคะแนนไปเลย
      const button = overlay.querySelector('button')!;
      setTimeout(() => { button.disabled = false; }, 700);
    }
    // เล่นอยู่แล้วกด Space ต้องไม่ไปโดนปุ่มที่เพิ่งคลิก และเนื้อหาหน้าก่อนต้องไม่เหลือให้ Enter กดซ้ำ
    if (screen === 'playing') overlay.innerHTML = '';
    (document.activeElement as HTMLElement | null)?.blur();
    this.wake();
  }
}
