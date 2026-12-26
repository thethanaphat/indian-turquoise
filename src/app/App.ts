import { COMBO_MS, COMBO_TIME_EVERY, MAX_MS, RELAX_LEVELS, biggestGroup, createGame, groupPoints, multiplierFor, tap, tick, type Game, type Level, type Mode } from '../core/game.js';
import { addDaily, addDays, dailyTargets, dayKey, starsFor, streaks, type DailyLog } from '../core/daily.js';
import { addEntry, type Records } from '../core/records.js';
import { Board } from './board';
import { LEVEL_ICON, SCENE, gemIcon, medallion } from './scene';
import * as sound from './sound';
import { loadDaily, loadGame, loadLevel, loadMusic, loadMuted, loadRecords, saveDaily, saveGame, saveLevel, saveMusic, saveMuted, saveRecords, trackOf, trackOfGame, type RecordTrack, type Track } from './storage';

type Screen = 'home' | 'stats' | 'how' | 'playing' | 'paused' | 'over';

const MENUS: Screen[] = ['home', 'stats', 'how'];
type Choice = Mode | 'daily';
const CHOICES: Choice[] = ['competitive', 'relax', 'daily'];
const MODE_NAME: Record<Choice, string> = { competitive: 'Competitive', relax: 'Relax', daily: 'กระดานวันนี้' };
// ตั้งชื่อตามเวลาว่างที่มี เดาความยาวเกมได้จากชื่อ
const LEVEL_NAME: Record<Level, string> = { 50: 'จิบกาแฟ', 100: 'พักบ่าย', 200: 'วันหยุด' };

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const shortDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
const starRow = (n: number) => `<span class="stars" role="img" aria-label="${n} จาก 3 ดาว">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;
const secs = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 1 : 0)}`;

export class App {
  game: Game;
  screen: Screen = 'home';
  private readonly board: Board;
  private mode: Choice = 'competitive';
  private daily: DailyLog = loadDaily();
  private month = 0; // เดือนที่ดูในปฏิทิน 0 = เดือนนี้ -1 = เดือนก่อน
  private level: Level = loadLevel();
  private records: Record<RecordTrack, Records> = {
    competitive: loadRecords('competitive'), relax50: loadRecords('relax50'), relax100: loadRecords('relax100'), relax200: loadRecords('relax200'),
  };
  private readonly medallion = medallion();
  private muted = loadMuted();
  private music = loadMusic();
  private last = 0;
  private frame = 0;
  private shownScore = 0;
  private shownGrid: Game['grid'] | null = null;
  private lastSecond = 0;
  private readonly el: Record<'score' | 'best' | 'time' | 'bar' | 'mult' | 'combo' | 'dots' | 'overlay' | 'bonus' | 'pause' | 'stage' | 'shell' | 'menu' | 'menuBody' | 'biggest' | 'bestLabel', HTMLElement>;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <main class="shell" data-el="shell">
        <div class="panel"><header class="hud">
          <div class="stat"><span>คะแนน</span><strong data-el="score">0</strong><small><i data-el="bestLabel">ดีสุด</i> <b data-el="best">0</b></small></div>
          <div class="clock"><strong data-el="time">60</strong><em data-el="bonus" aria-live="polite"></em></div>
          <div class="tools">
            <button data-el="pause" data-act="pause" aria-label="พักหรือหยุดเล่น">❚❚</button>
          </div>
        </header>
        <div class="timebar"><i data-el="bar"></i></div>
        <div class="combo"><b data-el="mult">×1</b><div class="combobar"><i data-el="combo"></i></div><span class="dots" data-el="dots">${'<i></i>'.repeat(COMBO_TIME_EVERY)}</span><span class="biggest" data-el="biggest"></span></div></div>
        <div class="stage" data-el="stage"><section class="overlay" data-el="overlay"></section></div>
      </main>
      <section class="menu" data-el="menu">${SCENE}<div class="menu-body" data-el="menuBody"></div></section>`;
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
        this.panel.querySelector<HTMLButtonElement>('[data-default]')?.click();
      } else if (e.code === 'KeyM') this.act('mute');
      else if (e.code === 'KeyN') this.act('music');
      else if (e.code === 'Escape' || e.code === 'KeyP') {
        const back = this.screen === 'stats' || this.screen === 'how';
        this.act(back ? 'home' : this.screen === 'paused' ? 'resume' : 'pause');
      }
    });
    // สลับแอปหรือมีสายเข้า ให้พักเอง ไม่งั้นเวลาหมดโดยไม่ได้เล่น
    const leave = () => {
      // Relax ไม่มีนาฬิกา ไม่ต้องขึ้นหน้าพักให้รำคาญ เกมถูกบันทึกทุกครั้งที่จิ้มอยู่แล้ว
      if (this.game.mode === 'competitive') this.pause();
      sound.sleep();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    window.addEventListener('pagehide', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('focus', () => {
      // เปิดค้างไว้ข้ามคืน กระดานวันนี้ต้องเป็นของวันใหม่
      if (MENUS.includes(this.screen)) this.show(this.screen);
      if (navigator.userActivation?.hasBeenActive) sound.unlock(); });

    sound.setMuted(this.muted);
    this.show('home');
  }

  private pause(): void {
    if (this.screen === 'playing') this.show('paused');
  }

  /** ส่วนที่ผู้เล่นกดได้ตอนนี้: เมนูเต็มจอ หรือการ์ดที่ลอยบนกระดาน */
  private get panel(): HTMLElement {
    return MENUS.includes(this.screen) ? this.el.menuBody : this.el.overlay;
  }

  /** ช่องเก็บสถิติและเกมค้างของโหมดกับระดับที่เลือกอยู่ */
  private track(choice: Choice = this.mode): Track {
    return choice === 'daily' ? 'daily' : trackOf(choice, this.level);
  }

  /** ปุ่มระบุโหมดต่อท้ายได้ เช่น start:relax ถ้าไม่ระบุใช้โหมดล่าสุด */
  private act(action: string): void {
    sound.unlock();
    const [name, mode] = action.split(':');
    if (CHOICES.includes(mode as Choice)) this.mode = mode as Choice;
    if (name === 'month') {
      this.month = Math.min(0, this.month + Number(mode));
      this.show('stats');
      return;
    }
    if (name === 'level') {
      this.level = RELAX_LEVELS.find((n) => String(n) === mode) ?? this.level;
      saveLevel(this.level);
      this.show(this.screen);
      return;
    }
    if (name === 'start') {
      saveGame(this.track(), null);
      this.play(this.mode === 'daily'
        ? createGame(Math.random, 'relax', 50, dayKey(new Date()))
        : createGame(Math.random, this.mode, this.level));
      if (this.mode === 'competitive') sound.restartMusic();
    } else if (name === 'continue') {
      const saved = this.saved(this.mode);
      if (saved) this.play(saved);
      else this.show('home');
    } else if (name === 'pause') this.pause();
    else if (name === 'resume' && this.screen === 'paused') this.show('playing');
    else if (name === 'home' || name === 'stats' || name === 'how') this.show(name);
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
      const b = this.panel.querySelector(`[data-act="${act}"]`);
      if (!b) continue;
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `${label} <small>${on ? 'เปิด' : 'ปิด'}</small>`;
    }
    // เพลงเร็วเฉพาะตอนแข่ง เมนูและหน้าสรุปผลกลับมาเป็นเปียโน · ตอนพักเบาลงให้รู้ว่าเกมหยุดอยู่
    const racing = this.game.mode === 'competitive' && (this.screen === 'playing' || this.screen === 'paused');
    sound.setMusic(!this.music ? 0 : (racing ? 0.8 : 1.7) * (this.screen === 'paused' ? 0.4 : 1), racing ? 'competitive' : 'relax');
  }

  private tapStone(index: number): void {
    if (this.screen !== 'playing') return;
    sound.unlock();
    const spots = this.board.spots(index);
    const result = tap(this.game, index, Math.random);
    if (result.kind === 'single') {
      if (result.lostMs > 0) {
        this.board.miss(index);
        sound.playMiss();
      }
    } else if (result.kind === 'clear') {
      this.board.cleared(spots, result.color, `+${fmt(result.points)}`);
      sound.playClear(spots.length, result.chain || Math.floor(spots.length / 3));
      if (result.bonusMs >= 100) {
        this.flashBonus(`+${secs(result.bonusMs)} วิ`);
        sound.playBonus();
      }
      if (spots.length >= 7) navigator.vibrate?.(30);
      if (this.game.over) this.finish();
      else if (this.game.mode === 'relax') saveGame(trackOfGame(this.game), this.game);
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
    if (moving || (this.screen === 'playing' && this.game.started && this.game.mode === 'competitive') || this.shownScore !== this.game.score) {
      this.frame = requestAnimationFrame(this.loop);
    }
  };

  private hud(): void {
    const { game, el } = this;
    const gap = game.score - this.shownScore;
    this.shownScore = gap < 5 ? game.score : this.shownScore + gap * 0.2;
    el.score.textContent = fmt(this.shownScore);
    el.bestLabel.textContent = 'ดีสุด';
    if (game.daily) {
      // บอกเป้าถัดไประหว่างเล่น จะได้ตัดสินใจว่าควรเสี่ยงเลี้ยงต่อไหม
      const goals = dailyTargets(game.daily.day);
      const next = goals.findIndex((t) => game.score < t);
      el.bestLabel.textContent = next < 0 ? 'ดีสุดวันนี้' : '★'.repeat(next + 1);
      el.best.textContent = fmt(next < 0 ? Math.max(this.daily[game.daily.day]?.score ?? 0, this.shownScore) : goals[next]);
    } else el.best.textContent = fmt(Math.max(this.records[trackOf(game.mode, game.moves)].top[0]?.score ?? 0, this.shownScore));
    el.shell.dataset.mode = game.mode;
    if (game.mode === 'relax') {
      el.shell.classList.remove('low');
      el.time.textContent = String(game.movesLeft);
      el.bar.style.transform = `scaleX(${game.movesLeft / game.moves})`;
      // กระดานเปลี่ยนเฉพาะตอนจิ้ม ไม่ต้องหาใหม่ทุกเฟรม
      if (this.shownGrid !== game.grid) {
        this.shownGrid = game.grid;
        const { size, color } = biggestGroup(game.grid);
        el.biggest.innerHTML = `${gemIcon(color)}ก้อนใหญ่สุดตอนนี้ <b>${size}</b> เม็ด <span>+${fmt(groupPoints(size))}</span>`;
      }
      return;
    }
    const second = Math.ceil(game.timeLeft / 1000);
    el.time.textContent = String(second);
    const low = game.started && second <= 10;
    el.shell.classList.toggle('low', low);
    sound.setUrgent(low);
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
    if (this.game.daily) {
      const { log, best } = addDaily(this.daily, this.game.daily.day, this.game.score, this.game.bestGroup);
      this.daily = log;
      saveDaily(log);
      saveGame('daily', null);
      sound.playOver();
      this.show('over', best ? 0 : -1);
      return;
    }
    const track = trackOf(this.game.mode, this.game.moves);
    const { score, bestGroup, bestChain, elapsed } = this.game;
    const { records, rank } = addEntry(this.records[track], { score, group: bestGroup, chain: bestChain, at: Date.now() }, elapsed);
    this.records[track] = records;
    saveRecords(track, records);
    saveGame(track, null);
    sound.playOver();
    this.show('over', rank);
  }

  private topList(track: RecordTrack, rank = -1): string {
    const day = (at: number) => new Date(at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    return `<ol class="top">${this.records[track].top.map((e, i) => `<li class="${i === rank ? 'me' : ''}"><span>${i + 1}</span><b>${fmt(e.score)}</b><small>${day(e.at)}</small></li>`).join('')}</ol>`;
  }

  private levels(): string {
    return `<div class="tabs levels" role="group" aria-label="จำนวนครั้ง">${RELAX_LEVELS.map((n) => `<button data-act="level:${n}" aria-pressed="${n === this.level}"><span>${LEVEL_ICON[n]}${LEVEL_NAME[n]}</span><small>${n} ครั้ง</small></button>`).join('')}</div>`;
  }

  /** เกมที่หยุดไว้ · กระดานของวันก่อนหมดอายุแล้ว ไม่ให้เล่นต่อ */
  private saved(choice: Choice): Game | null {
    const game = loadGame(this.track(choice));
    return game?.daily && game.daily.day !== dayKey(new Date()) ? null : game;
  }

  private dailyButton(): string {
    const today = dayKey(new Date());
    const saved = this.saved('daily');
    const done = this.daily[today];
    const { now } = streaks(this.daily, today);
    const about = done ? `ดีสุด ${fmt(done.score)} เล่นแล้ว ${done.tries} รอบ` : 'หินชุดเดิมทั้งวัน ลองซ้ำเพื่อวางแผนให้ดีขึ้น';
    return `<div class="mode daily">
      <button class="go" data-act="${saved ? 'continue' : 'start'}:daily">${gemIcon(2)}
        <span><strong>${MODE_NAME.daily} <em>${shortDay(today)}</em>${starRow(done?.stars ?? 0)}</strong>
        <small>${saved ? `<b>เล่นต่อ</b> ${fmt(saved.score)} คะแนน เหลือ ${saved.movesLeft} ครั้ง` : about}</small>${now > 1 ? `<small class="best">เล่นติดต่อกัน ${now} วัน</small>` : ''}</span></button>
      ${saved ? '<button class="again" data-act="start:daily">เริ่มใหม่</button>' : ''}</div>`;
  }

  private calendar(): string {
    const today = dayKey(new Date());
    const first = new Date();
    first.setDate(1);
    first.setMonth(first.getMonth() + this.month);
    const start = dayKey(first);
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length: count }, (_, i) => {
      const day = addDays(start, i);
      const e = this.daily[day];
      const label = e ? `${shortDay(day)} ${fmt(e.score)} คะแนน ${e.stars} ดาว` : shortDay(day);
      return `<li class="${e ? 'played' : ''}${day === today ? ' today' : ''}" aria-label="${label}">${i + 1}<small>${'★'.repeat(e?.stars ?? 0)}</small></li>`;
    });
    // ใหม่สุดอยู่บน ดูย้อนเดือนก่อนได้ด้วยปุ่มเดียวกับปฏิทิน
    const rows = Object.keys(this.daily).filter((d) => d.startsWith(start.slice(0, 7))).sort().reverse().map((d) => {
      const e = this.daily[d];
      return `<tr><th scope="row">${shortDay(d)}</th><td>${e.first ? fmt(e.first) : '–'}</td><td><b>${fmt(e.score)}</b></td><td>${e.tries}</td><td>${e.full ? `รอบ ${e.full}` : e.stars === 3 ? '✓' : '–'}</td></tr>`;
    });
    const history = rows.length ? `<div class="history" tabindex="0" role="region" aria-label="ผลย้อนหลังรายวัน"><table><thead><tr><th>วัน</th><th>รอบแรก</th><th>ดีสุด</th><th>เล่น</th><th>★★★</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '';
    const { now, longest } = streaks(this.daily, today);
    const total = Object.values(this.daily).reduce((sum, e) => sum + e.stars, 0);
    const done = this.daily[today];
    const goals = dailyTargets(today).map((t, i) => `<div class="${(done?.score ?? 0) >= t ? 'hit' : ''}"><dt>${'★'.repeat(i + 1)}</dt><dd>${fmt(t)}</dd></div>`).join('');
    return `<p class="note">วันนี้ ${done ? `ดีสุด <b>${fmt(done.score)}</b> จาก ${done.tries} รอบ` : 'ยังไม่ได้เล่น'}</p><dl class="goals">${goals}</dl>
      <div class="month"><button data-act="month:-1" aria-label="เดือนก่อน">‹</button><b>${first.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}</b><button data-act="month:1" aria-label="เดือนถัดไป"${this.month === 0 ? ' disabled' : ''}>›</button></div>
      <ol class="calendar">${['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((d) => `<li class="head" aria-hidden="true">${d}</li>`).join('')}${first.getDay() ? `<li class="gap" style="grid-column:span ${first.getDay()}" aria-hidden="true"></li>` : ''}${cells.join('')}</ol>${history}
      <dl><div><dt>ติดต่อกัน</dt><dd>${now} วัน</dd></div><div><dt>นานสุด</dt><dd>${longest} วัน</dd></div><div><dt>ดาวรวม</dt><dd>${fmt(total)}</dd></div></dl>`;
  }

  private modeButton(mode: Mode, gem: number, about: string): string {
    const saved = this.saved(mode);
    const best = this.records[trackOf(mode, this.level)].top[0]?.score;
    const left = saved && (mode === 'relax' ? `${saved.movesLeft} ครั้ง` : `${Math.ceil(saved.timeLeft / 1000)} วิ`);
    const line = saved ? `<b>เล่นต่อ</b> ${fmt(saved.score)} คะแนน เหลือ ${left}` : about;
    return `<div class="mode ${mode}">
      <button class="go" data-act="${saved ? 'continue' : 'start'}:${mode}"${mode === 'competitive' ? ' data-default' : ''}>${gemIcon(gem)}
        <span><strong>${MODE_NAME[mode]}</strong><small>${line}</small>${best ? `<small class="best">ดีสุด ${fmt(best)}</small>` : ''}</span></button>
      ${saved ? `<button class="again" data-act="start:${mode}">เริ่มใหม่</button>` : ''}
      ${mode === 'relax' ? this.levels() : ''}</div>`;
  }

  private page(screen: Screen): string {
    if (screen === 'home') {
      return `<div class="home"><header>${this.medallion}<h1><span>Indian</span>Turquoise</h1></header>
        <nav>${this.dailyButton()}
        ${this.modeButton('competitive', 1, 'แข่งความเร็ว ต่อคอมโบ ชิงเวลาเพิ่ม')}
        ${this.modeButton('relax', 0, 'ไม่จับเวลา ค่อย ๆ เลี้ยงกลุ่มใหญ่')}
        <div class="links"><button data-act="stats">สถิติ</button><button data-act="how">วิธีเล่น</button><button class="toggle" data-act="music"></button><button class="toggle" data-act="mute"></button></div></nav></div>`;
    }
    if (screen === 'stats') {
      const mode = this.mode;
      const tabs = CHOICES.map((m) => `<button data-act="stats:${m}" aria-pressed="${m === mode}">${m === 'daily' ? 'ประจำวัน' : MODE_NAME[m]}</button>`).join('');
      if (mode === 'daily') {
        return `<div class="card"><h2>สถิติ</h2><div class="tabs three">${tabs}</div>${this.calendar()}<button class="plain" data-act="home">กลับ</button></div>`;
      }
      const track = trackOf(mode, this.level);
      const r = this.records[track];
      const box = (dt: string, dd: string) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
      const boxes = [box('เล่นจบแล้ว', `${fmt(r.games)} เกม`), box('กลุ่มใหญ่สุด', `${r.bestGroup} เม็ด`)];
      if (mode === 'competitive') boxes.push(box('เล่นได้นานสุด', r.longestMs ? `${Math.round(r.longestMs / 1000)} วิ` : '–'), box('คอมโบสูงสุด', String(r.bestChain)));
      const n = r.recent.length;
      if (n) boxes.push(`<div class="wide">${box(`เฉลี่ย ${n} เกมล่าสุด`, fmt(r.recent.reduce((x, y) => x + y, 0) / n)).slice(5)}`);
      return `<div class="card"><h2>สถิติ</h2><div class="tabs three">${tabs}</div>${mode === 'relax' ? this.levels() : ''}
        ${r.games ? `<dl class="four">${boxes.join('')}</dl>${this.topList(track)}` : '<p class="note">ยังไม่มีสถิติ เล่นจบเกมแรกแล้วจะขึ้นที่นี่</p>'}
        <button class="plain" data-act="home">กลับ</button></div>`;
    }
    return `<div class="card"><h2>วิธีเล่น</h2>
      <ul class="how"><li>จิ้มหินสีเดียวกันที่ติดกัน <b>ตั้งแต่ 2 เม็ด</b></li><li>เก็บทีเดียวยิ่งเยอะ คะแนนยิ่งพุ่ง</li></ul>
      <h3>Competitive</h3><ul class="how"><li>เริ่มที่ 60 วิ เก็บ <b>7 เม็ดขึ้นไป</b> หรือต่อคอมโบ <b>ครบ 5</b> ได้เวลาเพิ่ม</li>
      <li>คอมโบนับกลุ่ม 3 เม็ดขึ้นไป ห่างกันไม่เกิน 2 วิ คะแนนคูณได้ถึง ×5</li><li>จิ้มเม็ดเดี่ยว เสีย 1 วิ และคอมโบขาด</li></ul>
      <h3>Relax</h3><ul class="how"><li>ไม่จับเวลา เลือกความยาวได้ <b>${RELAX_LEVELS.map((n) => `${LEVEL_NAME[n]} ${n}`).join(' · ')}</b> ครั้ง สถิติแยกกัน</li><li>ลองเลี้ยงสีหนึ่งไว้ เก็บสีอื่นให้มันร่วงมารวมกัน แล้วค่อยเก็บทีเดียว</li><li>เหนือกระดานบอกสีและขนาดก้อนใหญ่สุดตอนนี้ พร้อมคะแนนที่จะได้</li><li>จิ้มเม็ดเดี่ยวไม่เสียอะไร</li></ul>
      <p class="credit">เสียงเปียโน: Salamander Grand Piano โดย Alexander Holm (CC BY 3.0)</p>
      <h3>กระดานวันนี้</h3><ul class="how"><li>กติกาเดียวกับ Relax 50 ครั้ง กระดานใหม่ทุกเที่ยงคืน</li><li>หินชุดเดิมร่วงมาตามลำดับเดิมทุกรอบ ลองซ้ำแล้ววางแผนให้ดีขึ้นได้</li><li>เกณฑ์ดาวคิดตามความยากของกระดานวันนั้น</li></ul>
      <button class="plain" data-act="home">กลับ</button></div>`;
  }

  private card(screen: Screen, rank: number): string {
    const g = this.game;
    if (screen === 'paused') {
      return `<h2>พักอยู่</h2>${g.started ? '<p class="note">เก็บเกมนี้ไว้ให้แล้ว ปิดแอปไปทำธุระได้เลย</p>' : ''}
        <button class="primary" data-act="resume" data-default>เล่นต่อ</button>
        <div class="pair"><button class="plain" data-act="home">หน้าแรก</button><button class="plain" data-act="start">เริ่มใหม่</button></div>
        <div class="pair"><button class="toggle" data-act="music"></button><button class="toggle" data-act="mute"></button></div>`;
    }
    const relax = g.mode === 'relax';
    const boxes = relax
      ? `<div><dt>กลุ่มใหญ่สุด</dt><dd>${g.bestGroup}</dd></div><div><dt>เฉลี่ยต่อครั้ง</dt><dd>${fmt(g.score / g.moves)}</dd></div>`
      : `<div><dt>กลุ่มใหญ่สุด</dt><dd>${g.bestGroup}</dd></div><div><dt>คอมโบสูงสุด</dt><dd>${g.bestChain}</dd></div><div><dt>เล่นได้</dt><dd>${Math.round(g.elapsed / 1000)} วิ</dd></div>`;
    if (g.daily) {
      const goals = dailyTargets(g.daily.day);
      const stars = starsFor(g.score, g.daily.day);
      const today = this.daily[g.daily.day];
      return `<h2>${rank === 0 ? 'ดีที่สุดของวันนี้!' : `ครบ ${g.moves} ครั้งแล้ว`}</h2>
        <p class="won">${starRow(stars)}</p><p class="final">${fmt(g.score)}</p>
        <p class="note">${stars < 3 ? `อีก ${fmt(goals[stars] - g.score)} คะแนนถึง ${'★'.repeat(stars + 1)}` : 'ครบ 3 ดาวแล้ว เก่งมาก!'}</p>
        <dl><div><dt>กลุ่มใหญ่สุด</dt><dd>${g.bestGroup}</dd></div><div><dt>ดีสุดวันนี้</dt><dd>${fmt(today.score)}</dd></div><div><dt>รอบที่</dt><dd>${today.tries}</dd></div></dl>
        <button class="primary" data-act="start" data-default>ลองอีกรอบ</button>
        <div class="pair"><button class="plain" data-act="home">หน้าแรก</button><button class="plain" data-act="stats">ปฏิทิน</button></div>`;
    }
    return `<h2>${rank === 0 ? 'สถิติใหม่!' : relax ? `ครบ ${g.moves} ครั้งแล้ว` : 'หมดเวลา'}</h2>
      <p class="final">${fmt(g.score)}</p>${relax ? `<p class="note">${LEVEL_ICON[g.moves]}Relax · ${LEVEL_NAME[g.moves]}</p>` : ''}
      <dl class="${relax ? 'four' : ''}">${boxes}</dl>
      <button class="primary" data-act="start" data-default>เล่นอีกครั้ง</button>
      <div class="pair"><button class="plain" data-act="home">หน้าแรก</button><button class="plain" data-act="stats">สถิติ</button></div>`;
  }

  private show(screen: Screen, rank = -1): void {
    this.screen = screen;
    const { overlay, pause, menu, menuBody, shell } = this.el;
    const inMenu = MENUS.includes(screen);
    pause.hidden = screen !== 'playing';
    overlay.hidden = inMenu || screen === 'playing';
    // เมนูทับเกมเต็มจอ ต้องกดหรือกด Tab ทะลุไปถึงกระดานข้างใต้ไม่ได้
    menu.hidden = !inMenu;
    shell.inert = inMenu;
    // ตอนพักต้องบังกระดานมิด ไม่งั้นกดพักเพื่อนั่งหากลุ่มใหญ่ได้
    overlay.classList.toggle('solid', screen === 'paused' && this.game.mode === 'competitive');
    // บันทึกทันทีที่พัก (รวมตอนสลับแอป) มือถือปิดแอปเบื้องหลังเมื่อไรก็ได้โดยไม่บอก
    if (screen === 'paused') saveGame(trackOfGame(this.game), this.game.started ? this.game : null);
    // เล่นอยู่แล้วกด Space ต้องไม่ไปโดนปุ่มที่เพิ่งคลิก และเนื้อหาหน้าก่อนต้องไม่เหลือให้ Enter กดซ้ำ
    menuBody.innerHTML = inMenu ? this.page(screen) : '';
    menu.scrollTop = 0;
    overlay.innerHTML = overlay.hidden ? '' : `<div class="card">${this.card(screen, rank)}</div>`;
    (document.activeElement as HTMLElement | null)?.blur();
    // นิ้วที่ยังจิ้มรัวอยู่ตอนหมดเวลา จะไปโดนปุ่มแล้วข้ามหน้าคะแนนไปเลย
    overlay.inert = screen === 'over';
    if (screen === 'over') setTimeout(() => { overlay.inert = false; }, 700);
    this.syncToggles();
    this.wake();
  }
}
