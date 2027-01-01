import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import { Enemy } from "./entities/Enemy";
import type * as THREE_NS from "three";

export class WaveManager {
  enemies: Enemy[] = [];
  /** Current active wave number (1..totalWaves), or last wave if between waves. */
  wave = 0;
  totalWaves = 2;
  /** Waves fully cleared (0 until first clear, 2 when campaign done). */
  defeatedWaves = 0;
  betweenWaves = false;
  private interWaveTimer = 0;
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
    const spawns: Array<{ kind: "thrall" | "knight"; pos: THREE_NS.Vector3 }> = [];

    if (this.wave === 1) {
      spawns.push(
        { kind: "thrall", pos: new THREE.Vector3(-6, 0, -2) },
        { kind: "thrall", pos: new THREE.Vector3(5, 0, 0) },
        { kind: "thrall", pos: new THREE.Vector3(0, 0, 4) },
        { kind: "thrall", pos: new THREE.Vector3(-4, 0, 6) },
      );
    } else {
      spawns.push(
        { kind: "thrall", pos: new THREE.Vector3(-5, 0, 2) },
        { kind: "thrall", pos: new THREE.Vector3(6, 0, 3) },
        { kind: "knight", pos: new THREE.Vector3(0, 0, -3) },
        { kind: "knight", pos: new THREE.Vector3(-7, 0, -5) },
        { kind: "knight", pos: new THREE.Vector3(8, 0, -4) },
      );
    }

    spawns.forEach((s, i) => {
      const id = `w${this.wave}-e${i}`;
      const enemy = new Enemy(this.meshFactory, this.scene, s.kind, s.pos, id);
      this.wireEnemy(enemy);
      this.enemies.push(enemy);
    });
  }

  livingCount(): number {
    return this.enemies.filter((e) => e.alive).length;
  }

  /** True only after wave 2 is defeated and no enemies remain — not during inter-wave pause. */
  isCampaignVictory(): boolean {
    return (
      this.defeatedWaves >= this.totalWaves &&
      this.wave >= this.totalWaves &&
      this.livingCount() === 0 &&
      !this.betweenWaves &&
      this.interWaveTimer <= 0
    );
  }

  updateWaveState(dt: number): void {
    if (this.betweenWaves) {
      this.interWaveTimer -= dt;
      if (this.interWaveTimer <= 0) {
        this.spawnWave();
      }
      return;
    }

    if (this.defeatedWaves >= this.totalWaves) return;
    if (this.wave === 0 || this.livingCount() > 0) return;

    this.defeatedWaves = this.wave;
    if (this.wave < this.totalWaves) {
      this.betweenWaves = true;
      this.interWaveTimer = 1.8;
    }
  }
}