import * as THREE from "three";
import { GameAudio } from "@/audio/GameAudio";
import { createMeshFactory, type MeshFactoryMode } from "@/meshes/GltfMeshFactory";
import type { MeshFactory } from "@/meshes/types";
import { InputManager } from "./InputManager";
import { World } from "./World";
import { IsometricCamera } from "./IsometricCamera";
import { Player } from "./entities/Player";
import { WaveManager } from "./WaveManager";
import { GameUI, type GamePhase } from "@/ui/GameUI";
import { UpgradeScene, type UpgradePurchaseId } from "@/ui/UpgradeScene";
import {
  GOLD_MINIBOSS,
  MELEE_RANGE,
  SKILL_MELEE_RANGE_MUL,
} from "./constants";
import { CombatFeel } from "./CombatFeel";
import { DamageNumbers } from "@/ui/DamageNumbers";

function countMeshes(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private world: World;
  private isoCam: IsometricCamera;
  private meshFactory: MeshFactory;
  private meshMode: MeshFactoryMode;
  private player!: Player;
  private waves!: WaveManager;
  private input: InputManager;
  private audio = new GameAudio();
  private ui: GameUI;
  private upgradeScene: UpgradeScene;
  private phase: GamePhase = "title";
  private paused = false;
  private clock = new THREE.Clock();
  private skillPressedPrev = [false, false, false];
  private inventoryKeyHeld = false;
  private escPrev = false;
  private lastWaveAnnounced = 0;
  private wasBetweenWaves = false;
  private victoryAwarded = false;
  private damageNumbers: DamageNumbers;
  private combatFeel: CombatFeel;
  private readonly meleeFacing = new THREE.Vector3();
  private readonly toEnemy = new THREE.Vector3();
  private readonly snapDir = new THREE.Vector3();

  static async create(container: HTMLElement): Promise<Game> {
    const { factory, mode } = await createMeshFactory();
    return new Game(container, factory, mode);
  }

  private constructor(container: HTMLElement, meshFactory: MeshFactory, meshMode: MeshFactoryMode) {
    this.meshFactory = meshFactory;
    this.meshMode = meshMode;

    this.canvas = document.createElement("canvas");
    this.canvas.id = "game-canvas";
    container.appendChild(this.canvas);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.world = new World(this.meshFactory);
    this.isoCam = new IsometricCamera(1);
    this.input = new InputManager(this.canvas);
    this.ui = new GameUI(container);
    this.upgradeScene = new UpgradeScene(container);
    this.damageNumbers = new DamageNumbers(container);
    this.combatFeel = new CombatFeel(this.isoCam, this.damageNumbers, this.canvas);

    this.ui.onPauseResume(() => this.setPaused(false));
    this.ui.onToggleMute(() => {
      this.audio.toggleMute();
      this.ui.setMuteLabel(this.audio.isMuted());
      this.audio.uiClick();
    });
    this.ui.onMusicVolumeChange((v) => {
      this.audio.setMusicVolume(v);
    });
    this.ui.onSfxVolumeChange((v) => {
      this.audio.setSfxVolume(v);
    });
    this.ui.onRestart(() => this.restartRun());
    this.upgradeScene.onContinue(() => this.leaveUpgradeAndSpawnWave());
    this.upgradeScene.onBuy((id) => this.handleUpgradeBuy(id));

    this.resize();
    window.addEventListener("resize", () => this.resize());

    this.ui.onStart(async () => {
      await this.audio.unlock();
      this.audio.uiClick();
      this.audio.startMusic();
      this.startRun();
    });

    this.loop();

    if (import.meta.env.DEV) {
      (window as unknown as { __sotGame?: Game }).__sotGame = this;
    }
  }

  /** DEV playtest helper — jump straight to the final wave. */
  debugSpawnWave6(): void {
    if (!import.meta.env.DEV || !this.waves) return;
    this.phase = "playing";
    this.paused = false;
    this.ui.setPhase("playing");
    this.ui.showPauseMenu(false);
    this.upgradeScene.close();
    this.phase = "playing";
    if (this.player) {
      this.player.hp = this.player.maxHp;
    }
    for (const e of this.waves.enemies) e.group.removeFromParent();
    this.waves.enemies = [];
    this.waves.wave = 5;
    this.waves.defeatedWaves = 5;
    this.waves.betweenWaves = false;
    this.waves.spawnWave();
    this.lastWaveAnnounced = 6;
    this.ui.waveAnnouncement(6);
    if (this.player) this.ui.updateHud(this.player, this.waves);
  }

  /** DEV: pull player and mini-boss into the same isometric frame for screenshots. */
  debugFrameMinibossDemo(): void {
    if (!import.meta.env.DEV || !this.player || !this.waves) return;
    this.ui.hideToast();
    this.player.position.set(1.5, 0, -6.5);
    this.player.group.position.copy(this.player.position);
    const boss = this.waves.enemies.find((e) => e.alive && e.kind === "miniboss");
    if (boss) {
      boss.position.set(-2, 0, -10.5);
      boss.group.position.copy(boss.position);
    }
    this.isoCam.follow(this.player.position);
  }

  private setPaused(p: boolean): void {
    if (this.phase !== "playing") return;
    this.paused = p;
    if (p) this.damageNumbers.hideAll();
    this.ui.showPauseMenu(
      p,
      p ? { music: this.audio.getMusicVolume(), sfx: this.audio.getSfxVolume() } : undefined,
    );
    this.ui.setMuteLabel(this.audio.isMuted());
    if (p) this.audio.uiClick();
    else {
      this.clock = new THREE.Clock();
      this.audio.uiClick();
    }
  }

  private registerKill(enemy: { kind: "thrall" | "knight" | "miniboss" }): void {
    this.player.kills++;
    if (enemy.kind === "miniboss") {
      this.player.gold += GOLD_MINIBOSS;
      this.ui.flashToast("Avlu Muhafızı düştü!", 2800);
      this.audio.miniBossDefeat();
    } else if (enemy.kind === "knight") {
      this.player.gold += 15;
    } else {
      this.player.gold += 5;
    }
  }

  private handleUpgradeBuy(id: UpgradePurchaseId): boolean {
    let ok = false;
    if (id === "maxHp") ok = this.player.upgradeMaxHp();
    else if (id === "melee") ok = this.player.upgradeMeleeDamage();
    else if (id === "speed") ok = this.player.upgradeMoveSpeed();
    else if (id === "heal") ok = this.player.upgradeHeal();
    else if (id === "skill0") ok = this.player.reduceSkillCooldown(0);
    else if (id === "skill1") ok = this.player.reduceSkillCooldown(1);
    else if (id === "skill2") ok = this.player.reduceSkillCooldown(2);
    if (ok) {
      this.audio.uiClick();
      this.ui.updateHud(this.player, this.waves);
    }
    return ok;
  }

  private leaveUpgradeAndSpawnWave(): void {
    this.upgradeScene.close();
    this.phase = "playing";
    this.ui.setPhase("playing");
    this.audio.uiClick();
    this.waves.spawnWave();
    this.lastWaveAnnounced = this.waves.wave;
    this.ui.waveAnnouncement(this.waves.wave);
    this.ui.updateHud(this.player, this.waves);
    this.clock = new THREE.Clock();
  }

  private canEnterUpgradeScene(): boolean {
    if (this.phase !== "playing" || this.upgradeScene.isOpen()) return false;
    if (!this.waves.betweenWaves) return false;
    if (this.waves.defeatedWaves >= this.waves.totalWaves) return false;
    const delayDone = this.waves.interWaveTimer <= 0;
    const cdsIdle = this.player.areActionCooldownsIdle();
    if (!delayDone && !cdsIdle) return false;
    if (this.input.isPrimaryAttackHeld()) return false;
    if (this.player.isCombatAnimActive()) return false;
    return true;
  }

  private tryEnterUpgradeScene(): void {
    if (!this.canEnterUpgradeScene()) return;
    this.phase = "upgrade";
    this.ui.setPhase("upgrade");
    this.ui.hidePrepareBanner();
    this.damageNumbers.hideAll();
    this.upgradeScene.open(this.player);
  }

  getEnemyAimScreen(): { x: number; y: number } | null {
    if (!this.player || !this.waves) return null;
    let nearest: THREE.Vector3 | null = null;
    let nearestD = Infinity;
    for (const e of this.waves.enemies) {
      if (!e.alive) continue;
      const d = e.position.distanceTo(this.player.position);
      if (d < nearestD) {
        nearestD = d;
        nearest = e.position.clone();
      }
    }
    if (!nearest) return null;
    nearest.y = 1;
    const v = nearest.project(this.isoCam.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((-v.y + 1) / 2) * rect.height,
    };
  }

  getDebugState(): Record<string, unknown> {
    const p = this.player;
    return {
      phase: this.phase,
      paused: this.paused,
      meshMode: this.meshMode,
      playerMeshCount: this.player?.group ? countMeshes(this.player.group) : 0,
      hp: p?.hp ?? 0,
      maxHp: p?.maxHp ?? 0,
      meleeDamage: p?.getMeleeDamage() ?? 0,
      kills: p?.kills ?? 0,
      gold: p?.gold ?? 0,
      wave: this.waves?.wave ?? 0,
      betweenWaves: this.waves?.betweenWaves ?? false,
      interWaveTimer: this.waves?.interWaveTimer ?? 0,
      upgradeSceneOpen: this.upgradeScene.isOpen(),
      attackHeld: this.input?.isPrimaryAttackHeld() ?? false,
      combatAnim: this.player?.isCombatAnimActive() ?? false,
      living: this.waves?.livingCount() ?? 0,
      campaignVictory: this.waves?.isCampaignVictory() ?? false,
      muted: this.audio.isMuted(),
      musicVolume: this.audio.getMusicVolume(),
      sfxVolume: this.audio.getSfxVolume(),
      musicBusGain: this.audio.getMusicBusGain(),
      sfxBusGain: this.audio.getSfxBusGain(),
      masterOutputGain: this.audio.getMasterOutputGain(),
      musicPlaying: true,
      sfx: { ...this.audio.stats },
      toneReady: this.audio.isReady(),
      toneContext: this.audio.getToneContextState(),
      music: this.audio.getMusicInfo(),
      sfxTotal:
        this.audio.stats.footstep +
        this.audio.stats.attack +
        this.audio.stats.hit +
        this.audio.stats.hurt,
    };
  }

  private restartRun(): void {
    this.ui.showPauseMenu(false);
    this.audio.restartMusic();
    this.audio.uiClick();
    this.startRun();
  }

  private startRun(): void {
    this.phase = "playing";
    this.paused = false;
    this.ui.setPhase("playing");

    for (const child of [...this.world.scene.children]) {
      if (
        child.name === "player_mesh_root" ||
        child.name.startsWith("enemy_") ||
        child.name === "weapon_trail"
      ) {
        child.removeFromParent();
      }
    }

    this.victoryAwarded = false;
    this.damageNumbers.hideAll();
    this.combatFeel.reset();
    this.player = new Player(this.meshFactory, this.world.scene);
    this.waves = new WaveManager(this.world.scene, this.meshFactory);
    this.waves.onEnemyKilled = (enemy) => this.registerKill(enemy);
    this.waves.reset();
    this.lastWaveAnnounced = 1;
    this.wasBetweenWaves = false;
    this.upgradeScene.close();
    this.ui.setPhase("playing");
    this.ui.waveAnnouncement(1);
    this.clock = new THREE.Clock();
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.isoCam.setAspect(w / h);
  }

  private applyCombat(dt: number): void {
    const attacking = this.input.consumePrimaryAttack();

    if (attacking && this.player.tryMeleeAttack(this.audio)) {
      this.resolveMeleeHits(this.player.getMeleeHitbox().damage, MELEE_RANGE);
    }

    for (let i = 0; i < 3; i++) {
      const pressed = this.input.skillPressed(i);
      if (pressed && !this.skillPressedPrev[i]) {
        const skill = this.player.useSkill(i, this.audio);
        if (skill === "slash") {
          this.resolveMeleeHits(
            this.player.getSkillDamage("slash"),
            MELEE_RANGE * SKILL_MELEE_RANGE_MUL,
          );
        } else if (skill === "dash") {
          this.resolveMeleeHits(this.player.getSkillDamage("dash"), MELEE_RANGE);
        }
      }
      this.skillPressedPrev[i] = pressed;
    }

    for (const enemy of this.waves.enemies) {
      if (!enemy.alive) continue;
      const attacked = enemy.update(dt, this.player);
      if (attacked) {
        this.player.takeDamage(enemy.getAttackDamage(), this.audio);
      }
    }
  }

  private computeMeleeFacing(): void {
    this.meleeFacing.copy(this.player.facing);
    let nearestDist = Infinity;
    let haveSnap = false;
    for (const enemy of this.waves.enemies) {
      if (!enemy.alive) continue;
      const d = enemy.position.distanceTo(this.player.position);
      if (d > MELEE_RANGE * 1.15) continue;
      if (d < nearestDist) {
        nearestDist = d;
        this.snapDir.copy(enemy.position).sub(this.player.position);
        this.snapDir.y = 0;
        haveSnap = true;
      }
    }
    if (haveSnap && this.snapDir.lengthSq() > 0.0001) {
      this.snapDir.normalize();
      if (this.meleeFacing.dot(this.snapDir) > -0.15) {
        this.meleeFacing.copy(this.snapDir);
      }
    }
  }

  private resolveMeleeHits(damage: number, range: number): void {
    this.computeMeleeFacing();
    for (const enemy of this.waves.enemies) {
      if (!enemy.alive) continue;
      this.toEnemy.copy(enemy.position).sub(this.player.position);
      this.toEnemy.y = 0;
      const dist = this.toEnemy.length();
      if (dist > range) continue;
      if (dist > 0) {
        const rawDot = this.meleeFacing.x * this.toEnemy.x + this.meleeFacing.z * this.toEnemy.z;
        if (rawDot < 0.1 * dist) continue;
      }
      enemy.takeDamage(damage, this.audio);
      if (!this.paused) this.combatFeel.onPlayerHitEnemy(damage, enemy.position);
    }
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);

    if (this.phase === "playing") {
      const esc = this.input.escapePressed();
      if (esc && !this.escPrev) {
        this.setPaused(!this.paused);
      }
      this.escPrev = esc;
    }

    if (this.paused) {
      this.renderer.render(this.world.scene, this.isoCam.camera);
      return;
    }

    const realDt = Math.min(this.clock.getDelta(), 0.05);
    const simDt = this.phase === "playing" ? this.combatFeel.advance(realDt) : realDt;

    if (this.phase === "playing" && this.player) {
      const move = this.input.getMoveVector();
      const aim = this.input.getAimPoint(this.isoCam.camera);
      const clickMove = this.input.consumeClickMoveTarget(this.isoCam.camera);

      if (this.input.inventoryToggled()) {
        if (!this.inventoryKeyHeld) {
          this.inventoryKeyHeld = true;
          this.ui.toggleInventory(!this.ui.isInventoryOpen());
          this.audio.uiClick();
        }
      } else {
        this.inventoryKeyHeld = false;
      }

      this.player.update(simDt, move, clickMove, aim, this.audio);
      this.world.clampPosition(this.player.position);
      this.applyCombat(simDt);
      this.waves.updateWaveState();
      this.waves.tickInterWave(simDt);

      if (this.waves.betweenWaves && !this.wasBetweenWaves) {
        this.damageNumbers.hideAll();
      }
      this.wasBetweenWaves = this.waves.betweenWaves;
      this.tryEnterUpgradeScene();

      if (
        this.waves.wave !== this.lastWaveAnnounced &&
        this.waves.wave > 0 &&
        !this.waves.betweenWaves
      ) {
        this.lastWaveAnnounced = this.waves.wave;
        this.ui.waveAnnouncement(this.waves.wave);
      }

      if (this.player.isDead()) {
        this.damageNumbers.hideAll();
        this.phase = "defeat";
        this.audio.defeat();
        this.ui.setPhase("defeat", this.player, this.waves);
      } else if (!this.victoryAwarded && this.waves.isCampaignVictory()) {
        this.victoryAwarded = true;
        this.damageNumbers.hideAll();
        this.phase = "victory";
        this.audio.victory();
        this.ui.setPhase("victory", this.player, this.waves);
      }

      this.ui.updateHud(this.player, this.waves);
      this.isoCam.follow(this.player.position);
    }

    if (this.phase === "upgrade" && this.player) {
      this.isoCam.follow(this.player.position);
    }

    if (this.player && (this.phase === "victory" || this.phase === "defeat")) {
      this.ui.updateHud(this.player, this.waves);
      this.isoCam.follow(this.player.position);
    }

    this.renderer.render(this.world.scene, this.isoCam.camera);
  };
}