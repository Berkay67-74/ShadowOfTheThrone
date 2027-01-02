import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import { Enemy, type EnemyKind } from "./entities/Enemy";
import { UPGRADE_SCENE_DELAY_S } from "./constants";
import { TOTAL_WAVES, buildWaveSpawns } from "./waves";

export class WaveManager {
  enemies: Enemy[] = [];
  wave = 0;
  readonly totalWaves = TOTAL_WAVES;
  defeatedWaves = 0;
  betweenWaves = false;
  /** Counts down after entering between-waves; shop waits until this hits 0. */
  interWaveTimer = 0;
  onEnemyKilled?: (enemy: Enemy) => void;

  constructor(
    private scene: THREE.Scene,
    private meshFactory: MeshFactory,
  ) {}

  reset(): void {
    for (const e of this.enemies) e.group.removeFromParent();
    this.enemies = [];
    this.wave = 0;
    this.defeatedWaves = 0;
    this.betweenWaves = false;
    this.interWaveTimer = 0;
    this.spawnWave();
  }

  private wireEnemy(e: Enemy): void {
    e.onKilled = (enemy) => this.onEnemyKilled?.(enemy);
  }

  spawnWave(): void {
    if (this.wave >= this.totalWaves) return;
    this.wave++;
    this.betweenWaves = false;
    this.interWaveTimer = 0;
    const spawns = buildWaveSpawns(this.wave);
    spawns.forEach((s, i) => {
      const id = `w${this.wave}-e${i}`;
      const kind = s.kind as EnemyKind;
      const enemy = new Enemy(this.meshFactory, this.scene, kind, s.pos, id);
      this.wireEnemy(enemy);
      this.enemies.push(enemy);
    });
  }

  livingCount(): number {
    return this.enemies.filter((e) => e.alive).length;
  }

  isCampaignVictory(): boolean {
    return (
      this.defeatedWaves >= this.totalWaves &&
      this.wave >= this.totalWaves &&
      this.livingCount() === 0 &&
      !this.betweenWaves
    );
  }

  updateWaveState(): void {
    if (this.betweenWaves) return;
    if (this.defeatedWaves >= this.totalWaves) return;
    if (this.wave === 0 || this.livingCount() > 0) return;

    this.defeatedWaves = this.wave;
    if (this.wave < this.totalWaves) {
      this.betweenWaves = true;
      this.interWaveTimer = UPGRADE_SCENE_DELAY_S;
    }
  }

  tickInterWave(dt: number): void {
    if (!this.betweenWaves || this.interWaveTimer <= 0) return;
    this.interWaveTimer = Math.max(0, this.interWaveTimer - dt);
  }
}