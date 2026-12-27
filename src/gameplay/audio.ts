import type { DayPhase } from '../core/dayCycle';
import type { GameSettings } from '../core/save';

type TrackKey = 'day' | 'dusk' | 'night';

function trackForPhase(phase: DayPhase): TrackKey {
  if (phase === 'night') return 'night';
  if (phase === 'dusk') return 'dusk';
  return 'day';
}

const TRACK_URLS: Record<TrackKey, string> = {
  day: '/audio/day.mp3',
  dusk: '/audio/dusk.mp3',
  night: '/audio/night.mp3',
};

export type SfxName =
  | 'click'
  | 'open'
  | 'close'
  | 'pickup'
  | 'deliver'
  | 'stamp'
  | 'unlock'
  | 'hint'
  | 'jump'
  | 'land'
  | 'deploy'
  | 'launch'
  | 'drop'
  | 'crateLand'
  | 'lamp'
  | 'scatter'
  | 'splash'
  | 'thermal'
  | 'stepGrass'
  | 'stepWood'
  | 'stepWater'
  | 'day'
  | 'whistle'
  | 'bell'
  | 'thunder'
  | 'bikeBell'
  | 'kartHorn';

/**
 * 音乐：白天 / 黄昏 / 夜晚 三首由本机 suno-cli 生成的原创配乐（/public/audio），
 * 按游戏时段交叉淡化循环。环境风声与全部音效由 Web Audio 实时合成。
 */
export class AudioSystem {
  private settings: GameSettings;
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private ambienceGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private tracks: Partial<Record<TrackKey, HTMLAudioElement>> = {};
  private gains: Record<TrackKey, number> = { day: 0, dusk: 0, night: 0 };
  private desired: TrackKey = 'day';
  private sfxTimer = 0;
  private ambienceMode: DayPhase = 'day';
  private windStress = 0;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  /** 必须在用户手势（点击「开始送信 / 继续旅程」）里调用。 */
  unlock(phase: DayPhase = 'day'): void {
    this.desired = trackForPhase(phase);
    this.ambienceMode = phase;
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        this.ctx = new Ctor();
        this.buildAmbience();
      }
    } catch {
      this.ctx = null;
    }
    // 立即播放当前曲目（用户手势内）
    const el = this.ensureTrack(this.desired);
    if (el) {
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    }
    this.applyVolumes();
  }

  setSettings(settings: GameSettings): void {
    this.settings = settings;
    this.applyVolumes();
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.ambienceGain?.gain.setTargetAtTime(0.55 * settings.master * settings.sfx, t, 0.15);
    }
  }

  private buildAmbience(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const master = ctx.createGain();
    master.gain.value = 0.55 * this.settings.master * this.settings.sfx;
    src.connect(filter).connect(gain).connect(master).connect(ctx.destination);
    src.start();
    this.ambienceGain = master;
    this.windGain = gain;
    this.windFilter = filter;
    // 雨声层：高频为主的白噪，按天气权重淡入
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 850;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6400;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(hp).connect(lp).connect(rainGain).connect(ctx.destination);
    rainSrc.start();
    this.rainGain = rainGain;
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    }
  }

  private ensureTrack(key: TrackKey): HTMLAudioElement | null {
    let el = this.tracks[key];
    if (el) return el;
    try {
      el = new Audio(TRACK_URLS[key]);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.tracks[key] = el;
      return el;
    } catch {
      return null;
    }
  }

  private applyVolumes(): void {
    const s = this.settings;
    const mv = s.master * s.music * 0.9;
    (Object.keys(this.tracks) as TrackKey[]).forEach((k) => {
      const el = this.tracks[k];
      if (el) el.volume = Math.max(0, Math.min(1, this.gains[k] * mv));
    });
  }

  /** 每帧调用：时段切歌、风声、雨声、随机鸟鸣/虫鸣。 */
  update(
    dt: number,
    phase: DayPhase,
    speed: number,
    gliding: boolean,
    wading: boolean,
    weather: { rain: number; cloudy: number; mist: number } = { rain: 0, cloudy: 0, mist: 0 },
  ): void {
    this.desired = trackForPhase(phase);
    this.ambienceMode = phase;
    this.windStress = Math.min(1, Math.abs(speed) / 19 + (gliding ? 0.25 : 0) + (wading ? 0.1 : 0));

    for (const key of ['day', 'dusk', 'night'] as TrackKey[]) {
      const target = key === this.desired ? 1 : 0;
      const cur = this.gains[key];
      if (cur === target) continue;
      const step = dt / 2.6;
      const next = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
      this.gains[key] = next;
      const el = this.ensureTrack(key);
      if (el) {
        if (next > 0.001 && el.paused && this.unlocked) {
          const p = el.play();
          if (p && typeof p.catch === 'function') p.catch(() => undefined);
        }
        if (next <= 0.001 && !el.paused) el.pause();
        el.volume = Math.max(0, Math.min(1, next * this.settings.master * this.settings.music * 0.9));
      }
    }

    // 风声
    if (this.windGain && this.windFilter && this.ctx) {
      const t = this.ctx.currentTime;
      const stormWind = weather.cloudy * 0.022 + weather.rain * 0.07 + weather.mist * 0.012;
      const base = 0.018 + this.windStress * 0.1 + stormWind;
      const vol = this.settings.sfx * this.settings.master;
      this.windGain.gain.setTargetAtTime(base * vol + 0.004, t, 0.25);
      this.windFilter.frequency.setTargetAtTime(
        360 + this.windStress * 900 + (gliding ? 220 : 0) + weather.rain * 260,
        t,
        0.3,
      );
      if (this.rainGain) {
        const target = (weather.rain * 0.26 + weather.mist * 0.012) * vol;
        this.rainGain.gain.setTargetAtTime(target, t, 0.5);
      }
    }

    // 随机鸟鸣 / 虫鸣（阴雨时安静许多）
    this.sfxTimer -= dt;
    if (this.sfxTimer <= 0) {
      this.sfxTimer = phase === 'night' ? 1.6 + Math.random() * 2.6 : 2.2 + Math.random() * 3.4;
      const quiet = weather.rain + weather.cloudy * 0.8 + weather.mist * 0.5;
      if (phase === 'night') {
        if (quiet < 0.7) this.cricketChirp();
      } else if (quiet < 0.62 && (phase !== 'dusk' || Math.random() < 0.5)) {
        this.birdChirp();
      }
    }
  }

  private birdChirp(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const base = 1900 + Math.random() * 1300;
    const notes = 2 + Math.floor(Math.random() * 3);
    const out = ctx.createGain();
    out.gain.value = 0.035 * this.settings.sfx * this.settings.master;
    out.connect(ctx.destination);
    for (let i = 0; i < notes; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + i * 0.11 + Math.random() * 0.03;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + Math.random() * 350, t0);
      osc.frequency.exponentialRampToValueAtTime(base + 600 + Math.random() * 900, t0 + 0.07);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(1, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    }
  }

  private cricketChirp(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.022 * this.settings.sfx * this.settings.master;
    out.connect(ctx.destination);
    const pulses = 5;
    for (let i = 0; i < pulses; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + i * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(4200 + Math.random() * 200, t0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(1, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.05);
    }
  }

  /** Web Audio 合成音效。 */
  playSfx(name: SfxName): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const vol = 0.5 * this.settings.sfx * this.settings.master;
    if (vol <= 0.0001) return;
    switch (name) {
      case 'click':
        this.blip(720, 0.05, 'triangle', 0.25 * vol, 620);
        break;
      case 'open':
        this.noise(0.16, 2200, 0.3 * vol, 'highpass');
        this.blip(520, 0.08, 'sine', 0.16 * vol, 660);
        break;
      case 'close':
        this.noise(0.12, 1500, 0.22 * vol, 'highpass');
        break;
      case 'pickup':
        this.blip(660, 0.1, 'sine', 0.26 * vol, 920);
        this.blip(990, 0.12, 'sine', 0.2 * vol, 990, 0.07);
        break;
      case 'deliver':
        this.blip(784, 0.16, 'sine', 0.25 * vol, 784);
        this.blip(1046, 0.22, 'sine', 0.22 * vol, 1046, 0.1);
        break;
      case 'stamp':
        this.blip(130, 0.16, 'sine', 0.62 * vol, 58);
        this.noise(0.07, 800, 0.35 * vol, 'lowpass');
        this.blip(880, 0.25, 'sine', 0.16 * vol, 1320, 0.09);
        break;
      case 'unlock':
        [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.22, 'triangle', 0.24 * vol, f, i * 0.1));
        break;
      case 'hint':
        this.blip(420, 0.14, 'sine', 0.22 * vol, 330);
        break;
      case 'jump':
        this.blip(320, 0.16, 'sine', 0.24 * vol, 640);
        break;
      case 'land':
        this.blip(110, 0.14, 'sine', 0.4 * vol, 55);
        this.noise(0.08, 500, 0.2 * vol, 'lowpass');
        break;
      case 'deploy':
        this.noise(0.35, 1300, 0.32 * vol, 'bandpass');
        this.blip(300, 0.2, 'sine', 0.18 * vol, 520);
        break;
      case 'launch':
        this.noise(0.55, 900, 0.38 * vol, 'bandpass');
        this.blip(220, 0.35, 'sine', 0.26 * vol, 660);
        break;
      case 'drop':
        this.blip(520, 0.22, 'sine', 0.24 * vol, 260);
        this.noise(0.15, 900, 0.2 * vol, 'bandpass');
        break;
      case 'crateLand':
        this.blip(96, 0.2, 'sine', 0.55 * vol, 48);
        this.noise(0.1, 600, 0.3 * vol, 'lowpass');
        break;
      case 'lamp':
        this.blip(660, 0.2, 'sine', 0.2 * vol, 880);
        this.blip(990, 0.35, 'sine', 0.16 * vol, 1320, 0.12);
        break;
      case 'scatter':
        this.noise(0.16, 1200, 0.32 * vol, 'bandpass');
        this.blip(400, 0.16, 'triangle', 0.22 * vol, 210);
        break;
      case 'splash':
        this.noise(0.45, 1100, 0.45 * vol, 'lowpass');
        this.blip(180, 0.25, 'sine', 0.2 * vol, 80);
        break;
      case 'thermal':
        [392, 523, 659].forEach((f, i) => this.blip(f, 0.3, 'sine', 0.14 * vol, f * 1.02, i * 0.09));
        break;
      case 'stepGrass':
        this.noise(0.07, 1500 + Math.random() * 600, 0.13 * vol, 'highpass');
        break;
      case 'stepWood':
        this.blip(150 + Math.random() * 40, 0.06, 'triangle', 0.16 * vol, 110);
        this.noise(0.04, 900, 0.1 * vol, 'bandpass');
        break;
      case 'stepWater':
        this.noise(0.18, 800, 0.22 * vol, 'bandpass');
        break;
      case 'day': {
        const notes = [392, 523, 659, 784, 1046];
        notes.forEach((f, i) => this.blip(f, 0.35, 'sine', 0.2 * vol, f, i * 0.13));
        break;
      }
      case 'whistle':
        // 慢车汽笛：两个八度叠合的蒸汽哨音
        this.blip(540, 0.95, 'sine', 0.24 * vol, 500);
        this.blip(720, 0.9, 'triangle', 0.13 * vol, 690);
        this.noise(0.85, 1500, 0.16 * vol, 'bandpass');
        break;
      case 'bell':
        // 站台铜铃「叮——叮——」
        this.blip(1180, 0.55, 'sine', 0.2 * vol, 1160);
        this.blip(1650, 0.4, 'sine', 0.09 * vol, 1640, 0.02);
        this.blip(1180, 0.55, 'sine', 0.16 * vol, 1160, 0.32);
        break;
      case 'thunder':
        this.noise(2.0, 130, 0.5 * vol, 'lowpass');
        this.blip(54, 1.7, 'sine', 0.32 * vol, 30);
        this.noise(1.2, 260, 0.22 * vol, 'lowpass');
        break;
      case 'bikeBell':
        // 单车铜铃：叮铃两下
        this.blip(1760, 0.5, 'sine', 0.2 * vol, 1750);
        this.blip(2637, 0.32, 'sine', 0.08 * vol, 2630, 0.01);
        this.blip(1760, 0.55, 'sine', 0.16 * vol, 1750, 0.17);
        this.blip(2637, 0.34, 'sine', 0.06 * vol, 2630, 0.18);
        break;
      case 'kartHorn':
        // 卡丁车小喇叭：叭叭
        this.blip(392, 0.15, 'triangle', 0.2 * vol, 392);
        this.blip(494, 0.15, 'sawtooth', 0.07 * vol, 494);
        this.blip(392, 0.2, 'triangle', 0.2 * vol, 386, 0.2);
        this.blip(494, 0.2, 'sawtooth', 0.07 * vol, 488, 0.2);
        break;
    }
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain: number, slideTo: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, Math.min(1, gain)), t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, freq: number, gain: number, type: BiquadFilterType): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, Math.min(1, gain)), t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  dispose(): void {
    for (const key of Object.keys(this.tracks) as TrackKey[]) {
      const el = this.tracks[key];
      if (el) {
        el.pause();
        el.src = '';
      }
      this.tracks[key] = undefined;
    }
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }

  /** 供调试/测试读取当前曲目增益。 */
  debugState(): { desired: TrackKey; gains: Record<TrackKey, number>; unlocked: boolean; ambience: DayPhase } {
    return { desired: this.desired, gains: { ...this.gains }, unlocked: this.unlocked, ambience: this.ambienceMode };
  }
}
