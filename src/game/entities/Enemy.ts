import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import type { Player } from "./Player";
import type { GameAudio } from "@/audio/GameAudio";
import {
  ENEMY_FLASH_EMISSIVE,
  ENEMY_FLASH_EMISSIVE_INTENSITY,
  ENEMY_HIT_FLASH_DURATION_S,
  ENEMY_HIT_SCALE_PUNCH,
  MINIBOSS_VISUAL_SCALE,
} from "../constants";

export type EnemyKind = "thrall" | "knight" | "miniboss";

type EnemyFlashMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

function isEnemyFlashMaterial(material: THREE.Material): material is EnemyFlashMaterial {
  return (
    material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial
  );
}

export class Enemy {
  readonly group: THREE.Group;
  readonly kind: EnemyKind;
  position = new THREE.Vector3();
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackCooldown = 0;
  attackInterval: number;
  alive = true;
  id: string;
  onKilled?: (enemy: Enemy) => void;

  private hitFlash = 0;
  private readonly visualScale: number;
  private readonly toPlayer = new THREE.Vector3();
  private readonly flashMats: EnemyFlashMaterial[] = [];

  constructor(
    meshFactory: MeshFactory,
    scene: THREE.Scene,
    kind: EnemyKind,
    pos: THREE.Vector3,
    id: string,
  ) {
    this.kind = kind;
    this.id = id;
    this.visualScale = kind === "miniboss" ? MINIBOSS_VISUAL_SCALE : 1;
    this.group = meshFactory.createEnemyMesh(kind);
    this.position.copy(pos);
    this.group.position.copy(pos);
    scene.add(this.group);

    this.group.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      for (const material of mats) {
        if (!isEnemyFlashMaterial(material)) continue;
        material.emissive.setHex(0x000000);
        this.flashMats.push(material);
      }
    });

    if (kind === "thrall") {
      this.hp = 40;
      this.maxHp = 40;
      this.damage = 8;
      this.speed = 3.5;
      this.attackInterval = 1.2;
    } else if (kind === "knight") {
      this.hp = 80;
      this.maxHp = 80;
      this.damage = 11;
      this.speed = 2.8;
      this.attackInterval = 1.6;
    } else {
      this.hp = 220;
      this.maxHp = 220;
      this.damage = 16;
      this.speed = 2.2;
      this.attackInterval = 1.9;
    }
  }

  update(dt: number, player: Player): boolean {
    if (!this.alive) return false;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      const punch = this.hitFlash > 0 ? ENEMY_HIT_SCALE_PUNCH : 1;
      this.group.scale.setScalar(punch * this.visualScale);
      const flashT = this.hitFlash / ENEMY_HIT_FLASH_DURATION_S;
      const e = flashT > 0 ? ENEMY_FLASH_EMISSIVE_INTENSITY * flashT : 0;
      for (let i = 0; i < this.flashMats.length; i++) {
        const m = this.flashMats[i]!;
        m.emissive.setHex(e > 0 ? ENEMY_FLASH_EMISSIVE : 0x000000);
        m.emissiveIntensity = e;
      }
    } else if (Math.abs(this.group.scale.x - this.visualScale) > 0.001) {
      this.group.scale.setScalar(this.visualScale);
      for (let i = 0; i < this.flashMats.length; i++) {
        const m = this.flashMats[i]!;
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    this.toPlayer.copy(player.position).sub(this.position);
    this.toPlayer.y = 0;
    const dist = this.toPlayer.length();

    if (dist > 1.1) {
      this.toPlayer.multiplyScalar(1 / dist);
      this.position.addScaledVector(this.toPlayer, this.speed * dt);
    } else if (this.attackCooldown <= 0) {
      this.attackCooldown = this.attackInterval;
      return true;
    }

    this.group.position.copy(this.position);
    if (dist > 0.01) {
      this.group.rotation.y = Math.atan2(this.toPlayer.x, this.toPlayer.z);
    }
    return false;
  }

  takeDamage(amount: number, sfx: GameAudio): void {
    if (!this.alive) return;
    this.hp -= amount;
    sfx.hit();
    this.hitFlash = ENEMY_HIT_FLASH_DURATION_S;
    if (this.hp <= 0) {
      this.alive = false;
      sfx.enemyDeath();
      this.group.visible = false;
      this.onKilled?.(this);
    }
  }

  getAttackDamage(): number {
    return this.damage;
  }
}