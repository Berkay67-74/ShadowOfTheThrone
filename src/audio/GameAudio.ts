import * as Tone from "tone";

/**
 * Master bus: pause-menu mute silences music and SFX together.
 * Music starts only after unlock() from a user gesture.
 */
export class GameAudio {
  private ready = false;
  private musicStarted = false;
  private muted = false;

  readonly master = new Tone.Gain(1).toDestination();
  readonly sfxBus = new Tone.Gain(0.9).connect(this.master);
  readonly musicBus = new Tone.Gain(0.42).connect(this.master);

  private lastFootstep = 0;
  private musicLoop: Tone.Loop | null = null;
  private drone: Tone.PolySynth | null = null;
  private lead: Tone.Synth | null = null;
  private reverb: Tone.Reverb | null = null;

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
    this.reverb = new Tone.Reverb({ decay: 2.8, wet: 0.28 }).connect(this.sfxBus);
    await this.reverb.generate();

    const musicRev = new Tone.Reverb({ decay: 4, wet: 0.45 }).connect(this.musicBus);
    await musicRev.generate();

    this.drone = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 1.2, decay: 0.3, sustain: 0.85, release: 2.5 },
    }).connect(musicRev);
    this.drone.volume.value = -16;

    this.lead = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.08, decay: 0.25, sustain: 0.15, release: 1.2 },
    }).connect(musicRev);
    this.lead.volume.value = -20;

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
    this.master.gain.rampTo(mute ? 0 : 1, 0.08);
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
      const chords = progression[step % progression.length]!;
      d.triggerAttackRelease([...chords], "1.9n", time);
      const note = melody[step % melody.length];
      if (note) l.triggerAttackRelease(note, "4n", time + 0.05, 0.35);
      step++;
    }, "2n");
    this.musicLoop.start(0);
    Tone.getTransport().bpm.value = 72;
    Tone.getTransport().start();
  }

  stopMusic(): void {
    this.musicLoop?.stop();
    Tone.getTransport().stop();
    this.musicStarted = false;
  }

  private gated(): boolean {
    return this.ready && !this.muted;
  }

  footstep(): void {
    if (!this.gated()) return;
    const t = performance.now();
    if (t - this.lastFootstep < 280) return;
    this.lastFootstep = t;
    this.stats.footstep++;
    const click = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
    }).connect(this.sfxBus);
    click.volume.value = -26;
    click.triggerAttackRelease("C1", "16n");
  }

  attackSwing(): void {
    if (!this.gated()) return;
    this.stats.attack++;
    const noise = new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.002, decay: 0.08, sustain: 0, release: 0.02 },
    }).connect(new Tone.Filter(900, "bandpass").connect(this.sfxBus));
    noise.volume.value = -14;
    noise.triggerAttackRelease("16n");
    const ring = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.12, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 20,
      resonance: 2800,
      octaves: 0.4,
    }).connect(this.sfxBus);
    ring.volume.value = -22;
    ring.triggerAttackRelease("G2", "32n", Tone.now(), 0.4);
  }

  hit(): void {
    if (!this.gated()) return;
    this.stats.hit++;
    const thud = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 0.8,
    }).connect(this.sfxBus);
    thud.volume.value = -12;
    thud.triggerAttackRelease("G1", "16n");
    const scrape = new Tone.NoiseSynth({
      noise: { type: "brown" },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.01 },
    }).connect(new Tone.Filter(500, "lowpass").connect(this.sfxBus));
    scrape.volume.value = -18;
    scrape.triggerAttackRelease("32n");
  }

  skillCast(): void {
    if (!this.gated()) return;
    this.stats.skill++;
    const now = Tone.now();
    const chime = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.02, decay: 0.35, sustain: 0, release: 0.5 },
    }).connect(this.reverb ?? this.sfxBus);
    chime.volume.value = -14;
    chime.triggerAttackRelease(["D4", "A4"], "8n", now);
  }

  enemyDeath(): void {
    if (!this.gated()) return;
    this.stats.death++;
    const now = Tone.now();
    const bell = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.01, decay: 0.6, sustain: 0, release: 0.8 },
    }).connect(this.reverb ?? this.sfxBus);
    bell.volume.value = -10;
    bell.triggerAttackRelease("A2", "4n", now);
    bell.frequency.exponentialRampTo(55, 0.5, now);
  }

  playerHurt(): void {
    if (!this.gated()) return;
    this.stats.hurt++;
    const slap = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.05 },
    }).connect(new Tone.Filter(350, "lowpass").connect(this.sfxBus));
    slap.volume.value = -10;
    slap.triggerAttackRelease("16n");
    const groan = new Tone.Oscillator({ type: "triangle", frequency: 90 }).connect(this.sfxBus);
    groan.volume.value = -20;
    groan.start();
    groan.stop("+0.12");
  }

  uiClick(): void {
    if (!this.gated()) return;
    this.stats.ui++;
    const click = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.05 },
    }).connect(this.sfxBus);
    click.volume.value = -22;
    click.triggerAttackRelease("E5", "32n");
  }

  victory(): void {
    if (!this.gated()) return;
    this.stats.victory++;
    const now = Tone.now();
    const fanfare = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.05, decay: 0.3, sustain: 0.2, release: 0.6 },
    }).connect(this.sfxBus);
    fanfare.volume.value = -10;
    [["D3", "F3", "A3"], ["E3", "G3", "B3"], ["F3", "A3", "D4"]].forEach((ch, i) => {
      fanfare.triggerAttackRelease(ch, "4n", now + i * 0.22);
    });
  }

  defeat(): void {
    if (!this.gated()) return;
    this.stats.defeat++;
    const now = Tone.now();
    const doom = new Tone.Synth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.2, decay: 0.8, sustain: 0, release: 1.5 },
    }).connect(this.musicBus);
    doom.volume.value = -8;
    doom.triggerAttackRelease("D2", "2n", now);
    doom.frequency.exponentialRampTo(36, 1.2, now);
  }
}