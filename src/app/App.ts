import { COMBO_MS, COMBO_TIME_EVERY, MAX_MS, createGame, multiplierFor, tap, tick, type Game } from '../core/game.js';
import { addEntry, type Records } from '../core/records.js';
import { Board } from './board';
import * as sound from './sound';
import { loadGame, loadMusic, loadMuted, loadRecords, saveGame, saveMusic, saveMuted, saveRecords } from './storage';

type Screen = 'home' | 'stats' | 'how' | 'playing' | 'paused' | 'over';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const secs = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 1 : 0)}`;

export class App {
  game: Game;
  screen: Screen = 'home';
  private readonly board: Board;
  private records: Records = loadRecords();
  private muted = loadMuted();
  private music = loadMusic();
  private last = 0;
  private frame = 0;
  private shownScore = 0;
  private lastSecond = 0;
  private readonly el: Record<'score' | 'best' | 'time' | 'bar' | 'mult' | 'combo' | 'dots' | 'overlay' | 'bonus' | 'pause' | 'stage', HTMLElement>;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <main class="shell">
        <div class="panel"><header class="hud">
          <div class="stat"><span>คะแนน</span><strong data-el="score">0</strong><small>ดีสุด <b data-el="best">0</b></small></div>
          <div class="clock"><strong data-el="time">60</strong><em data-el="bonus" aria-live="polite"></em></div>
          <div class="tools">
            <button data-el="pause" data-act="pause" aria-label="พักหรือหยุดเล่น">❚❚</button>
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
      if ((e.code === 'Enter' || e.code === 'Space') && !(document.activeElement instanceof HTMLButtonElement) && !this.el.overlay.inert) {
        this.el.overlay.querySelector<HTMLButtonElement>('.primary')?.click();
      } else if (e.code === 'KeyM') this.act('mute');
      else if (e.code === 'KeyN') this.act('music');
      else if (e.code === 'Escape' || e.code === 'KeyP') {
        const back = this.screen === 'stats' || this.screen === 'how';
        this.act(back ? 'home' : this.screen === 'paused' ? 'resume' : 'pause');
      }
    });
    // สลับแอปหรือมีสายเข้า ให้พักเอง ไม่งั้นเวลาหมดโดยไม่ได้เล่น
    const leave = () => { this.pause(); sound.sleep(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    window.addEventListener('pagehide', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('focus', () => { if (navigator.userActivation?.hasBeenActive) sound.unlock(); });

    sound.setMuted(this.muted);
    this.show('home');
  }

  private pause(): void {
    if (this.screen === 'playing') this.show('paused');
  }

  private act(name: string): void {
    sound.unlock();
    if (name === 'start') {
      saveGame(null);
      this.play(createGame(Math.random));
    } else if (name === 'continue') {
      const saved = loadGame();
      if (saved) this.play(saved);
      else this.show('home');
    } else if (name === 'pause') this.pause();
    else if (name === 'resume' && this.screen === 'paused') this.show('playing');
    else if (name === 'home') {
      // เปลี่ยนเป็นกระดานประกอบฉาก ไม่ให้เห็นกระดานจริงของเกมที่หยุดไว้
      if (this.game.started) this.setGame(createGame(Math.random));
      this.show('home');
    } else if (name === 'stats' || name === 'how') this.show(name);
    else if (name === 'mute') {
      this.muted = !this.muted;
      saveMuted(this.muted);
      sound.setMuted(this.muted);
      sound.playClear(4, 2);
      this.syncToggles();
    } else if (name === 'music') {
      this.music = !this.music;
      saveMusic(this.music);
      this.syncToggles();
    }
  }

  private setGame(game: Game): void {
    this.game = game;
    this.shownScore = game.score;
    this.board.setGame(game);
  }

  private play(game: Game): void {
    this.setGame(game);
    this.show('playing');
  }

  private syncToggles(): void {
    for (const [act, on, label] of [['music', this.music, 'เพลง'], ['mute', !this.muted, 'เสียง']] as const) {
      const b = this.el.overlay.querySelector(`[data-act="${act}"]`);
      if (!b) continue;
      b.setAttribute('aria-pressed', String(on));
      b.textContent = `${label} ${on ? 'เปิด' : 'ปิด'}`;
    }
    // ตอนพักเบาลง ให้รู้ว่าเกมหยุดอยู่
    sound.setMusic(!this.music ? 0 : this.screen === 'paused' ? 0.6 : 1.5);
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
    const { score, bestGroup, bestChain, elapsed } = this.game;
    const { records, rank } = addEntry(this.records, { score, group: bestGroup, chain: bestChain, at: Date.now() }, elapsed);
    this.records = records;
    saveRecords(records);
    saveGame(null);
    sound.playOver();
    this.show('over', rank);
  }

  private topList(rank = -1): string {
    const day = (at: number) => new Date(at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    return `<ol class="top">${this.records.top.map((e, i) => `<li class="${i === rank ? 'me' : ''}"><span>${i + 1}</span><b>${fmt(e.score)}</b><small>${day(e.at)}</small></li>`).join('')}</ol>`;
  }

  private card(screen: Screen, rank: number): string {
    const toggles = '<div class="pair"><button class="toggle" data-act="music"></button><button class="toggle" data-act="mute"></button></div>';
    if (screen === 'home') {
      const saved = loadGame();
      return `<h1>Indian Turquoise</h1>
        ${saved ? `<button class="primary" data-act="continue">เล่นต่อ<small>${fmt(saved.score)} คะแนน · เหลือ ${Math.ceil(saved.timeLeft / 1000)} วิ</small></button>
        <button class="plain" data-act="start">เริ่มเกมใหม่</button>` : '<button class="primary" data-act="start">เริ่มเล่น</button>'}
        <div class="pair"><button class="plain" data-act="stats">สถิติ</button><button class="plain" data-act="how">วิธีเล่น</button></div>
        ${toggles}`;
    }
    if (screen === 'stats') {
      const r = this.records;
      return `<h2>สถิติ</h2>
        ${r.games ? `<dl class="four"><div><dt>เล่นจบแล้ว</dt><dd>${fmt(r.games)} เกม</dd></div><div><dt>เล่นได้นานสุด</dt><dd>${r.longestMs ? `${Math.round(r.longestMs / 1000)} วิ` : '–'}</dd></div><div><dt>กลุ่มใหญ่สุด</dt><dd>${r.bestGroup} เม็ด</dd></div><div><dt>คอมโบสูงสุด</dt><dd>${r.bestChain}</dd></div></dl>${this.topList()}` : '<p class="note">ยังไม่มีสถิติ เล่นจบเกมแรกแล้วจะขึ้นที่นี่</p>'}
        <button class="plain" data-act="home">กลับ</button>`;
    }
    if (screen === 'how') {
      return `<h2>วิธีเล่น</h2><ul class="how">
          <li>จิ้มหินสีเดียวกันที่ติดกัน <b>ตั้งแต่ 2 เม็ด</b></li>
          <li>เก็บทีเดียวยิ่งเยอะ คะแนนยิ่งพุ่ง</li>
          <li>เก็บ <b>7 เม็ดขึ้นไป</b> หรือต่อคอมโบ <b>ครบ 5</b> ได้เวลาเพิ่ม</li>
          <li>คอมโบนับกลุ่ม 3 เม็ดขึ้นไป ห่างกันไม่เกิน 2 วิ</li>
          <li>จิ้มเม็ดเดี่ยว เสีย 1 วิ และคอมโบขาด</li>
        </ul><button class="plain" data-act="home">กลับ</button>`;
    }
    if (screen === 'paused') {
      return `<h2>พักอยู่</h2>${this.game.started ? '<p class="note">เก็บเกมนี้ไว้ให้แล้ว ปิดแอปไปทำธุระได้เลย</p>' : ''}
        <button class="primary" data-act="resume">เล่นต่อ</button>
        <div class="pair"><button class="plain" data-act="home">หน้าแรก</button><button class="plain" data-act="start">เริ่มใหม่</button></div>
        ${toggles}`;
    }
    const g = this.game;
    return `<h2>${rank === 0 ? 'สถิติใหม่!' : 'หมดเวลา'}</h2>
      <p class="final">${fmt(g.score)}</p>
      <dl><div><dt>กลุ่มใหญ่สุด</dt><dd>${g.bestGroup}</dd></div><div><dt>คอมโบสูงสุด</dt><dd>${g.bestChain}</dd></div><div><dt>เล่นได้</dt><dd>${Math.round(g.elapsed / 1000)} วิ</dd></div></dl>
      <button class="primary" data-act="start">เล่นอีกครั้ง</button>
      <div class="pair"><button class="plain" data-act="home">หน้าแรก</button><button class="plain" data-act="stats">สถิติ</button></div>`;
  }

  private show(screen: Screen, rank = -1): void {
    this.screen = screen;
    const { overlay, pause } = this.el;
    pause.hidden = screen !== 'playing';
    overlay.hidden = screen === 'playing';
    // ตอนพักต้องบังกระดานมิด ไม่งั้นกดพักเพื่อนั่งหากลุ่มใหญ่ได้
    overlay.classList.toggle('solid', screen === 'paused');
    // บันทึกทันทีที่พัก (รวมตอนสลับแอป) มือถือปิดแอปเบื้องหลังเมื่อไรก็ได้โดยไม่บอก
    if (screen === 'paused') saveGame(this.game.started ? this.game : null);
    // เล่นอยู่แล้วกด Space ต้องไม่ไปโดนปุ่มที่เพิ่งคลิก และเนื้อหาหน้าก่อนต้องไม่เหลือให้ Enter กดซ้ำ
    overlay.innerHTML = screen === 'playing' ? '' : `<div class="card">${this.card(screen, rank)}</div>`;
    (document.activeElement as HTMLElement | null)?.blur();
    // นิ้วที่ยังจิ้มรัวอยู่ตอนหมดเวลา จะไปโดนปุ่มแล้วข้ามหน้าคะแนนไปเลย
    overlay.inert = screen === 'over';
    if (screen === 'over') setTimeout(() => { overlay.inert = false; }, 700);
    this.syncToggles();
    this.wake();
  }
}
