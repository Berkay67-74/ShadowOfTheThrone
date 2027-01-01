import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import type { Player } from "./Player";
import type { GameAudio } from "@/audio/GameAudio";

export type EnemyKind = "thrall" | "knight";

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

  constructor(
    meshFactory: MeshFactory,
    scene: THREE.Scene,
    kind: EnemyKind,
    pos: THREE.Vector3,
    id: string,
  ) {
    this.kind = kind;
    this.id = id;
    this.group = meshFactory.createEnemyMesh(kind);
    this.position.copy(pos);
    this.group.position.copy(pos);
    scene.add(this.group);

    if (kind === "thrall") {
      this.hp = 40;
      this.maxHp = 40;
      this.damage = 8;
      this.speed = 3.5;
      this.attackInterval = 1.2;
    } else {
      this.hp = 80;
      this.maxHp = 80;
      this.damage = 11;
      this.speed = 2.8;
      this.attackInterval = 1.6;
    }
  }

  update(dt: number, player: Player): boolean {
    if (!this.alive) return false;
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      const s = this.hitFlash > 0 ? 1.08 : 1;
      this.group.scale.setScalar(s);
    }
    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    const toPlayer = player.position.clone().sub(this.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();

    if (dist > 1.1) {
      toPlayer.normalize();
      this.position.addScaledVector(toPlayer, this.speed * dt);
    } else if (this.attackCooldown <= 0) {
      this.attackCooldown = this.attackInterval;
      return true;
    }

    this.group.position.copy(this.position);
    if (dist > 0.01) {
      this.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    }
    return false;
  }

  takeDamage(amount: number, sfx: GameAudio): void {
    if (!this.alive) return;
    this.hp -= amount;
    sfx.hit();
    this.hitFlash = 0.08;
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