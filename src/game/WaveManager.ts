import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import { Enemy, type EnemyKind } from "./entities/Enemy";
import { TOTAL_WAVES, buildWaveSpawns } from "./waves";

export class WaveManager {
  enemies: Enemy[] = [];
  wave = 0;
  readonly totalWaves = TOTAL_WAVES;
  defeatedWaves = 0;
  betweenWaves = false;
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
    this.spawnWave();
  }

  private wireEnemy(e: Enemy): void {
    e.onKilled = (enemy) => this.onEnemyKilled?.(enemy);
  }

  spawnWave(): void {
    if (this.wave >= this.totalWaves) return;
    this.wave++;
    this.betweenWaves = false;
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
    }
  }
}