import * as THREE from "three";
import type { IsometricCamera } from "./IsometricCamera";
import type { DamageNumbers } from "@/ui/DamageNumbers";
import {
  CAMERA_SHAKE_DURATION_S,
  CAMERA_SHAKE_INTENSITY,
  HIT_STOP_DURATION_S,
  HIT_STOP_TIME_SCALE,
} from "./constants";

/**
 * Hit-stop, camera shake, and damage floaters — no per-frame allocations.
 */
export class CombatFeel {
  private timeScale = 1;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private readonly shakeOffset = new THREE.Vector3();

  constructor(
    private isoCam: IsometricCamera,
    private damageNumbers: DamageNumbers,
    private canvas: HTMLCanvasElement,
  ) {}

  reset(): void {
    this.timeScale = 1;
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.shakeOffset.set(0, 0, 0);
  }

  /** Wall-clock dt in; returns simulation dt out. */
  advance(realDt: number): number {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= realDt;
      if (this.hitStopTimer <= 0) this.timeScale = 1;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer -= realDt;
      const life = Math.max(0, this.shakeTimer / CAMERA_SHAKE_DURATION_S);
      const amp = CAMERA_SHAKE_INTENSITY * life * life;
      const w = this.shakeTimer * 48;
      this.shakeOffset.set(
        Math.sin(w * 1.1) * amp,
        Math.sin(w * 1.7) * amp * 0.6,
        Math.cos(w * 0.9) * amp,
      );
      this.isoCam.setShakeOffset(this.shakeOffset);
    } else {
      this.shakeOffset.set(0, 0, 0);
      this.isoCam.setShakeOffset(this.shakeOffset);
    }
    const simDt = realDt * this.timeScale;
    this.damageNumbers.update(simDt);
    return simDt;
  }

  onPlayerHitEnemy(damage: number, worldPos: THREE.Vector3): void {
    this.timeScale = HIT_STOP_TIME_SCALE;
    this.hitStopTimer = HIT_STOP_DURATION_S;
    this.shakeTimer = CAMERA_SHAKE_DURATION_S;
    this.damageNumbers.spawn(damage, worldPos, this.isoCam.camera, this.canvas);
  }
}