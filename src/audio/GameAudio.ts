import * as Tone from "tone";

const VOICE_RETRIGGER_GAP_S = 0.005;

/**
 * Pooled Tone voices on shared buses — avoids per-hit `new Synth()` leaks that
 * crackle and drop out under combat. Master limiter prevents inter-sample clip.
 */
export class GameAudio {
  private ready = false;
  private musicStarted = false;
  private muted = false;

  private readonly master = new Tone.Gain(0.92).connect(new Tone.Limiter(-2).toDestination());
  private readonly sfxBus = new Tone.Gain(0.75).connect(this.master);
  private readonly musicBus = new Tone.Gain(0.38).connect(this.master);
  private readonly sfxComp = new Tone.Compressor({ threshold: -22, ratio: 3, attack: 0.003, release: 0.12 }).connect(
    this.sfxBus,
  );

  private lastFootstep = 0;
  private lastHitAt = 0;
  private lastDeathAt = 0;
  private musicLoop: Tone.Loop | null = null;
  private drone: Tone.PolySynth | null = null;
  private lead: Tone.Synth | null = null;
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

    const musicRev = new Tone.Reverb({ decay: 3.5, wet: 0.4 }).connect(this.musicBus);
    await musicRev.generate();

    this.drone = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.8, decay: 0.25, sustain: 0.7, release: 0.9 },
    }).connect(musicRev);
    this.drone.maxPolyphony = 6;
    this.drone.volume.value = -18;

    this.lead = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.06, decay: 0.2, sustain: 0.1, release: 0.35 },
    }).connect(musicRev);
    this.lead.volume.value = -22;

    this.ready = true;
  }

  isReady(): boolean {
    return this.ready;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    this.master.gain.rampTo(mute ? 0 : 0.92, 0.08);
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
    const d = this.drone!;
    const l = this.lead!;
    const progression = [
      ["D2", "A2", "F3"],
      ["C2", "G2", "E3"],
      ["B1", "F2", "D3"],
      ["C2", "G2", "E3"],
    ] as const;
    const melody = [null, "A3", "F3", "E3", "D3", null, "C3", "D3"] as const;
    let step = 0;

    this.musicLoop = new Tone.Loop((time) => {
      d.releaseAll(time);
      const chords = progression[step % progression.length]!;
      d.triggerAttackRelease([...chords], "1.5n", time, 0.55);
      const note = melody[step % melody.length];
      if (note) l.triggerAttackRelease(note, "8n", time + 0.05, 0.3);
      step++;
    }, "2n");
    this.musicLoop.start(0);
    Tone.getTransport().bpm.value = 72;
    Tone.getTransport().start();
  }

  stopMusic(): void {
    this.musicLoop?.stop();
    this.drone?.releaseAll();
    Tone.getTransport().stop();
    this.musicStarted = false;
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
}