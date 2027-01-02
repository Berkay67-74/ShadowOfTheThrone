import * as Tone from "tone";
import {
  AUDIO_MASTER_PEAK,
  AUDIO_MUSIC_BUS_BASE,
  AUDIO_MUSIC_VOLUME_SESSION_KEY,
  AUDIO_SFX_BUS_BASE,
  AUDIO_SFX_VOLUME_SESSION_KEY,
  AUDIO_VOLUME_SESSION_KEY,
} from "@/game/constants";

const VOICE_RETRIGGER_GAP_S = 0.005;

/** Courtyard theme — restrained Mount & Blade–style folk ambient (edit motifs below). */
const MUSIC_BPM = 72;
const MUSIC_LOOP_BARS = 16;
const MUSIC_LOOP_END = `${MUSIC_LOOP_BARS}:0:0` as const;

/** D Dorian harmony per 4-bar block: i – bVII – vi – v (exile circling the usurped throne). */
const COURTYARD_BLOCKS: ReadonlyArray<{ bass: string; pad: [string, string, string] }> = [
  { bass: "D2", pad: ["D3", "F3", "A3"] },
  { bass: "C2", pad: ["C3", "E3", "G3"] },
  { bass: "B1", pad: ["B2", "D3", "F3"] },
  { bass: "A1", pad: ["A2", "C3", "E3"] },
];

/** Sparse ney / lead — fifth falls through the courtyard mist, lands on D (Kaelen's name), brief lift, unresolved loop. */
const COURTYARD_MELODY: ReadonlyArray<{ bar: number; beat: number; note: string; dur: Tone.Unit.Time }> = [
  { bar: 0, beat: 0, note: "A3", dur: "2n" },
  { bar: 1, beat: 2, note: "G3", dur: "4n" },
  { bar: 2, beat: 0, note: "F3", dur: "2n" },
  { bar: 3, beat: 2, note: "E3", dur: "4n" },
  { bar: 4, beat: 0, note: "D3", dur: "1n" },
  { bar: 6, beat: 0, note: "C4", dur: "4n" },
  { bar: 6, beat: 2, note: "B3", dur: "4n" },
  { bar: 7, beat: 0, note: "A3", dur: "2n" },
  { bar: 9, beat: 2, note: "G3", dur: "4n" },
  { bar: 11, beat: 0, note: "F3", dur: "2n" },
  { bar: 13, beat: 0, note: "E3", dur: "4n" },
  { bar: 14, beat: 2, note: "D3", dur: "2n" },
  { bar: 15, beat: 2, note: "A3", dur: "4n" },
];

/**
 * Pooled Tone voices on shared buses — avoids per-hit `new Synth()` leaks that
 * crackle and drop out under combat. Master limiter prevents inter-sample clip.
 */
export class GameAudio {
  private ready = false;
  private musicStarted = false;
  private muted = false;
  /** Per-bus user levels 0–1 (persisted per tab). */
  private musicVolume = 1;
  private sfxVolume = 1;

  private readonly master = new Tone.Gain(AUDIO_MASTER_PEAK).connect(new Tone.Limiter(-2).toDestination());
  private readonly sfxBus = new Tone.Gain(AUDIO_SFX_BUS_BASE).connect(this.master);
  private readonly musicBus = new Tone.Gain(AUDIO_MUSIC_BUS_BASE).connect(this.master);
  private readonly sfxComp = new Tone.Compressor({ threshold: -22, ratio: 3, attack: 0.003, release: 0.12 }).connect(
    this.sfxBus,
  );

  private lastFootstep = 0;
  private lastHitAt = 0;
  private lastDeathAt = 0;
  private musicRev: Tone.Reverb | null = null;
  private readonly droneLayer = new Tone.Gain(1);
  private readonly motifLayer = new Tone.Gain(1);
  private dronePart: Tone.Part | null = null;
  private motifPart: Tone.Part | null = null;
  private bassDrone: Tone.Synth | null = null;
  private chordPad: Tone.PolySynth | null = null;
  private lute: Tone.PluckSynth | null = null;
  private ney: Tone.Synth | null = null;
  private tabor: Tone.MembraneSynth | null = null;
  private reverb: Tone.Reverb | null = null;

  private footSynth!: Tone.MembraneSynth;
  private swingNoise!: Tone.NoiseSynth;
  private swingMetal!: Tone.MetalSynth;
  private hitThud!: Tone.MembraneSynth;
  private hitScrape!: Tone.NoiseSynth;
  private skillChime!: Tone.PolySynth;
  private deathBell!: Tone.Synth;
  private hurtNoise!: Tone.NoiseSynth;
  private hurtTone!: Tone.Synth;
  private uiBlip!: Tone.Synth;
  private fanfare!: Tone.PolySynth;
  private doomSynth!: Tone.Synth;

  readonly stats = {
    footstep: 0,
    attack: 0,
    hit: 0,
    skill: 0,
    death: 0,
    hurt: 0,
    ui: 0,
    victory: 0,
    defeat: 0,
  };

  async unlock(): Promise<void> {
    if (this.ready) return;
    await Tone.start();

    this.loadSessionVolumes();
    this.applyMasterGain(0);
    this.applyBusGains(0);

    this.reverb = new Tone.Reverb({ decay: 2.2, wet: 0.22 }).connect(this.sfxComp);
    await this.reverb.generate();

    const swingFilter = new Tone.Filter(900, "bandpass").connect(this.sfxComp);
    const scrapeFilter = new Tone.Filter(500, "lowpass").connect(this.sfxComp);
    const hurtFilter = new Tone.Filter(350, "lowpass").connect(this.sfxComp);

    this.footSynth = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 1.2,
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.03 },
    }).connect(this.sfxComp);
    this.footSynth.volume.value = -28;

    this.swingNoise = new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.002, decay: 0.07, sustain: 0, release: 0.02 },
    }).connect(swingFilter);
    this.swingNoise.volume.value = -16;

    this.swingMetal = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.1, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 18,
      resonance: 2600,
      octaves: 0.35,
    }).connect(this.sfxComp);
    this.swingMetal.volume.value = -24;

    this.hitThud = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 0.7,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
    }).connect(this.sfxComp);
    this.hitThud.volume.value = -14;

    this.hitScrape = new Tone.NoiseSynth({
      noise: { type: "brown" },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    }).connect(scrapeFilter);
    this.hitScrape.volume.value = -20;

    this.skillChime = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.02, decay: 0.3, sustain: 0, release: 0.4 },
    }).connect(this.reverb);
    this.skillChime.maxPolyphony = 4;
    this.skillChime.volume.value = -16;

    this.deathBell = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.01, decay: 0.55, sustain: 0, release: 0.6 },
    }).connect(this.reverb);
    this.deathBell.volume.value = -12;

    this.hurtNoise = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 },
    }).connect(hurtFilter);
    this.hurtNoise.volume.value = -14;

    this.hurtTone = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.005, decay: 0.1, sustain: 0, release: 0.05 },
    }).connect(this.sfxComp);
    this.hurtTone.volume.value = -22;

    this.uiBlip = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.04 },
    }).connect(this.sfxComp);
    this.uiBlip.volume.value = -24;

    this.fanfare = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.04, decay: 0.28, sustain: 0.15, release: 0.5 },
    }).connect(this.sfxComp);
    this.fanfare.maxPolyphony = 6;
    this.fanfare.volume.value = -12;

    this.doomSynth = new Tone.Synth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.15, decay: 0.7, sustain: 0, release: 1.2 },
    }).connect(this.musicBus);
    this.doomSynth.volume.value = -10;

    this.musicRev = new Tone.Reverb({ decay: 3.2, wet: 0.28 }).connect(this.musicBus);
    await this.musicRev.generate();
    this.droneLayer.connect(this.musicRev);
    this.motifLayer.connect(this.musicRev);

    this.bassDrone = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.2, decay: 0.35, sustain: 0.75, release: 1.6 },
    }).connect(this.droneLayer);
    this.bassDrone.volume.value = -8;

    this.chordPad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 1.4, decay: 0.45, sustain: 0.55, release: 2.2 },
    }).connect(this.droneLayer);
    this.chordPad.maxPolyphony = 4;
    this.chordPad.volume.value = -14;

    const neyFilter = new Tone.Filter(1400, "lowpass").connect(this.motifLayer);
    neyFilter.Q.value = 0.7;

    this.lute = new Tone.PluckSynth({
      attackNoise: 1.2,
      dampening: 4200,
      resonance: 0.82,
    }).connect(this.motifLayer);
    this.lute.volume.value = -14;

    this.ney = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.12, decay: 0.25, sustain: 0.45, release: 0.85 },
    }).connect(neyFilter);
    this.ney.volume.value = -12;

    this.tabor = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 1.4,
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
    }).connect(this.motifLayer);
    this.tabor.volume.value = -26;

    this.applyBusGains(0);

    this.ready = true;
  }

  private clampVolume(linear01: number): number {
    return Math.min(1, Math.max(0, linear01));
  }

  private loadSessionVolumes(): void {
    const legacy = sessionStorage.getItem(AUDIO_VOLUME_SESSION_KEY);
    const legacyVal =
      legacy !== null && Number.isFinite(Number(legacy))
        ? this.clampVolume(Number(legacy))
        : 1;

    const storedMusic = sessionStorage.getItem(AUDIO_MUSIC_VOLUME_SESSION_KEY);
    const storedSfx = sessionStorage.getItem(AUDIO_SFX_VOLUME_SESSION_KEY);
    this.musicVolume =
      storedMusic !== null && Number.isFinite(Number(storedMusic))
        ? this.clampVolume(Number(storedMusic))
        : legacyVal;
    this.sfxVolume =
      storedSfx !== null && Number.isFinite(Number(storedSfx))
        ? this.clampVolume(Number(storedSfx))
        : legacyVal;
  }

  getMusicInfo(): { bpm: number; mode: string; loopBars: number; started: boolean } {
    return {
      bpm: MUSIC_BPM,
      mode: "D Dorian",
      loopBars: MUSIC_LOOP_BARS,
      started: this.musicStarted,
    };
  }

  isReady(): boolean {
    return this.ready;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getMusicBusGain(): number {
    return this.musicBus.gain.value;
  }

  getSfxBusGain(): number {
    return this.sfxBus.gain.value;
  }

  /** Effective master gain (0 when muted). */
  getMasterOutputGain(): number {
    return this.muted ? 0 : AUDIO_MASTER_PEAK;
  }

  private applyMasterGain(rampS = 0.08): void {
    this.master.gain.rampTo(this.muted ? 0 : AUDIO_MASTER_PEAK, rampS);
  }

  private applyBusGains(rampS = 0.08): void {
    this.musicBus.gain.rampTo(AUDIO_MUSIC_BUS_BASE * this.musicVolume, rampS);
    this.sfxBus.gain.rampTo(AUDIO_SFX_BUS_BASE * this.sfxVolume, rampS);
  }

  setMusicVolume(linear01: number): void {
    this.musicVolume = this.clampVolume(linear01);
    sessionStorage.setItem(AUDIO_MUSIC_VOLUME_SESSION_KEY, String(this.musicVolume));
    this.applyBusGains();
  }

  setSfxVolume(linear01: number): void {
    this.sfxVolume = this.clampVolume(linear01);
    sessionStorage.setItem(AUDIO_SFX_VOLUME_SESSION_KEY, String(this.sfxVolume));
    this.applyBusGains();
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    this.applyMasterGain();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getToneContextState(): string {
    return Tone.getContext().state;
  }

  startMusic(): void {
    if (!this.ready || this.musicStarted) return;
    this.musicStarted = true;

    const bass = this.bassDrone!;
    const pad = this.chordPad!;
    const lute = this.lute!;
    const ney = this.ney!;
    const tabor = this.tabor!;

    type DroneEv = { kind: "bass"; note: string } | { kind: "pad"; notes: [string, string, string] };
    type MotifEv =
      | { kind: "lute"; note: string; dur: Tone.Unit.Time }
      | { kind: "ney"; note: string; dur: Tone.Unit.Time }
      | { kind: "tabor" };

    const droneEvents: Array<[string, DroneEv]> = [];
    const motifEvents: Array<[string, MotifEv]> = [];

    for (let bar = 0; bar < MUSIC_LOOP_BARS; bar++) {
      const block = COURTYARD_BLOCKS[Math.floor(bar / 4) % COURTYARD_BLOCKS.length]!;
      const t = `${bar}:0:0`;
      droneEvents.push([t, { kind: "bass", note: block.bass }]);
      droneEvents.push([t, { kind: "pad", notes: block.pad }]);

      motifEvents.push([`${bar}:1:0`, { kind: "lute", note: block.pad[0], dur: "8n" }]);
      motifEvents.push([`${bar}:2:0`, { kind: "lute", note: block.pad[1], dur: "8n" }]);
      motifEvents.push([`${bar}:3:0`, { kind: "lute", note: block.pad[2], dur: "8n" }]);

      if (bar % 4 === 0) {
        motifEvents.push([`${bar}:1:0`, { kind: "tabor" }]);
        motifEvents.push([`${bar}:3:0`, { kind: "tabor" }]);
      }
    }

    for (const m of COURTYARD_MELODY) {
      motifEvents.push([`${m.bar}:${m.beat}:0`, { kind: "ney", note: m.note, dur: m.dur }]);
    }

    this.dronePart = new Tone.Part((time, ev: DroneEv) => {
      if (ev.kind === "bass") bass.triggerAttackRelease(ev.note, "1m", time, 0.72);
      else pad.triggerAttackRelease(ev.notes, "1m", time, 0.32);
    }, droneEvents);
    this.dronePart.loop = true;
    this.dronePart.loopEnd = MUSIC_LOOP_END;

    this.motifPart = new Tone.Part((time, ev: MotifEv) => {
      if (ev.kind === "lute") lute.triggerAttack(ev.note, time);
      else if (ev.kind === "ney") ney.triggerAttackRelease(ev.note, ev.dur, time, 0.38);
      else tabor.triggerAttackRelease("C2", "32n", time, 0.22);
    }, motifEvents);
    this.motifPart.loop = true;
    this.motifPart.loopEnd = MUSIC_LOOP_END;

    Tone.getTransport().bpm.value = MUSIC_BPM;
    Tone.getTransport().timeSignature = [4, 4];
    Tone.getTransport().loop = true;
    Tone.getTransport().loopStart = 0;
    Tone.getTransport().loopEnd = MUSIC_LOOP_END;

    this.dronePart.start(0);
    this.motifPart.start(0);
    Tone.getTransport().start("+0.05");
  }

  stopMusic(): void {
    this.dronePart?.stop();
    this.motifPart?.stop();
    this.dronePart?.dispose();
    this.motifPart?.dispose();
    this.dronePart = null;
    this.motifPart = null;
    this.chordPad?.releaseAll();
    this.ney?.triggerRelease();
    this.bassDrone?.triggerRelease();
    Tone.getTransport().stop();
    Tone.getTransport().loop = false;
    this.musicStarted = false;
  }

  restartMusic(): void {
    if (!this.ready) return;
    this.stopMusic();
    this.startMusic();
  }

  /** Future combat layer: duck the melody while keeping drone (call from Game when needed). */
  setMotifLayerGain(linear: number): void {
    this.motifLayer.gain.rampTo(linear, 0.4);
  }

  private gated(): boolean {
    return this.ready && !this.muted;
  }

  /**
   * Monophonic Tone voices throw if restarted at the same timestamp, which happens when
   * one swing hits several enemies. Stagger those starts so each one is valid and audible.
   */
  private nextVoiceStart(previous: number): number {
    return Math.max(Tone.now(), previous + VOICE_RETRIGGER_GAP_S);
  }

  footstep(): void {
    if (!this.gated()) return;
    const t = performance.now();
    if (t - this.lastFootstep < 280) return;
    this.lastFootstep = t;
    this.stats.footstep++;
    this.footSynth.triggerAttackRelease("C1", "32n");
  }

  attackSwing(): void {
    if (!this.gated()) return;
    this.stats.attack++;
    this.swingNoise.triggerAttackRelease("32n");
    this.swingMetal.triggerAttackRelease("G2", "64n", Tone.now(), 0.35);
  }

  hit(): void {
    if (!this.gated()) return;
    this.stats.hit++;
    this.lastHitAt = this.nextVoiceStart(this.lastHitAt);
    this.hitThud.triggerAttackRelease("G1", "32n", this.lastHitAt);
    this.hitScrape.triggerAttackRelease("64n", this.lastHitAt);
  }

  skillCast(): void {
    if (!this.gated()) return;
    this.stats.skill++;
    this.skillChime.triggerAttackRelease(["D4", "A4"], "16n");
  }

  enemyDeath(): void {
    if (!this.gated()) return;
    this.stats.death++;
    const at = (this.lastDeathAt = this.nextVoiceStart(this.lastDeathAt));
    this.deathBell.triggerAttackRelease("A2", "8n", at);
    this.deathBell.frequency.setValueAtTime(180, at);
    this.deathBell.frequency.exponentialRampTo(55, 0.45, at);
  }

  playerHurt(): void {
    if (!this.gated()) return;
    this.stats.hurt++;
    this.hurtNoise.triggerAttackRelease("32n");
    this.hurtTone.triggerAttackRelease("F2", "32n");
  }

  uiClick(): void {
    if (!this.gated()) return;
    this.stats.ui++;
    this.uiBlip.triggerAttackRelease("E5", "64n");
  }

  victory(): void {
    if (!this.gated()) return;
    this.stats.victory++;
    const now = Tone.now();
    [["D3", "F3", "A3"], ["E3", "G3", "B3"], ["F3", "A3", "D4"]].forEach((ch, i) => {
      this.fanfare.triggerAttackRelease(ch, "8n", now + i * 0.22, 0.6);
    });
  }

  defeat(): void {
    if (!this.gated()) return;
    this.stats.defeat++;
    const now = Tone.now();
    this.doomSynth.triggerAttackRelease("D2", "2n", now);
    this.doomSynth.frequency.setValueAtTime(73, now);
    this.doomSynth.frequency.exponentialRampTo(36, 1.0, now);
  }

  miniBossDefeat(): void {
    if (!this.gated()) return;
    const now = Tone.now();
    this.deathBell.triggerAttackRelease("D3", "8n", now, 0.7);
    this.skillChime.triggerAttackRelease(["D4", "F4", "A4"], "8n", now + 0.06, 0.5);
  }
}