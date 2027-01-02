import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import {
  MELEE_COOLDOWN,
  MELEE_DAMAGE,
  MELEE_RANGE,
  PLAYER_MAX_HP,
  PLAYER_SPEED,
  SKILL_COOLDOWNS,
  SKILL_DAMAGE,
  TRAIL_DURATION_MELEE_S,
  TRAIL_DURATION_SKILL_S,
  TRAIL_FORWARD_OFFSET,
  TRAIL_HEIGHT,
  TRAIL_SCALE_MELEE,
  TRAIL_SCALE_SKILL,
} from "../constants";
import type { GameAudio } from "@/audio/GameAudio";

export class Player {
  readonly group: THREE.Group;
  position = new THREE.Vector3(0, 0, 8);
  velocity = new THREE.Vector3();
  hp = PLAYER_MAX_HP;
  maxHp = PLAYER_MAX_HP;
  moveTarget: THREE.Vector3 | null = null;
  facing = new THREE.Vector3(0, 0, -1);
  meleeCooldown = 0;
  skillCooldowns = [0, 0, 0];
  wardActive = false;
  wardTimer = 0;
  invulnTimer = 0;
  kills = 0;
  gold = 0;
  inventory: string[] = ["Gölge Kılıcı", "Veliaht Pelerini", "Kırık Mühür x1"];

  private trail: THREE.Mesh;
  private trailTimer = 0;
  private trailSkill = false;

  constructor(meshFactory: MeshFactory, scene: THREE.Scene) {
    this.group = meshFactory.createPlayerMesh();
    this.group.position.copy(this.position);
    scene.add(this.group);
    this.trail = meshFactory.createWeaponTrailMesh();
    this.trail.visible = false;
    scene.add(this.trail);
  }

  update(dt: number, moveInput: THREE.Vector2, clickTarget: THREE.Vector3 | null, aim: THREE.Vector3 | null, sfx: GameAudio): void {
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.wardTimer > 0) {
      this.wardTimer -= dt;
      if (this.wardTimer <= 0) this.wardActive = false;
    }
    if (this.meleeCooldown > 0) this.meleeCooldown -= dt;
    for (let i = 0; i < 3; i++) {
      if (this.skillCooldowns[i]! > 0) this.skillCooldowns[i]! -= dt;
    }

    let moving = false;
    const dir = new THREE.Vector3(moveInput.x, 0, moveInput.y);

    if (clickTarget) {
      this.moveTarget = clickTarget.clone();
    }

    if (this.moveTarget) {
      const to = this.moveTarget.clone().sub(this.position);
      to.y = 0;
      const dist = to.length();
      if (dist > 0.35) {
        to.normalize();
        dir.add(to);
        moving = true;
      } else {
        this.moveTarget = null;
      }
    }

    if (dir.lengthSq() > 0) {
      dir.normalize();
      this.velocity.copy(dir.multiplyScalar(PLAYER_SPEED));
      this.position.addScaledVector(this.velocity, dt);
      moving = true;
    } else {
      this.velocity.set(0, 0, 0);
    }

    if (aim) {
      const look = aim.clone().sub(this.position);
      look.y = 0;
      if (look.lengthSq() > 0.01) {
        look.normalize();
        this.facing.copy(look);
      }
    } else if (this.velocity.lengthSq() > 0.01) {
      this.facing.copy(this.velocity).normalize();
    }

    this.group.position.copy(this.position);
    const angle = Math.atan2(this.facing.x, this.facing.z);
    this.group.rotation.y = angle;

    if (moving) sfx.footstep();

    if (this.trailTimer > 0) {
      this.trailTimer -= dt;
      this.trail.visible = this.trailTimer > 0;
      this.trail.position.copy(this.position).addScaledVector(this.facing, TRAIL_FORWARD_OFFSET);
      this.trail.position.y = TRAIL_HEIGHT;
      this.trail.rotation.y = angle;
      const mat = this.trail.material;
      if (mat instanceof THREE.MeshBasicMaterial) {
        const dur = this.trailSkill ? TRAIL_DURATION_SKILL_S : TRAIL_DURATION_MELEE_S;
        mat.opacity = 0.35 + 0.55 * (this.trailTimer / dur);
      }
      const sc = this.trailSkill ? TRAIL_SCALE_SKILL : TRAIL_SCALE_MELEE;
      this.trail.scale.set(sc[0], sc[1], sc[2]);
    }
  }

  tryMeleeAttack(sfx: GameAudio): boolean {
    if (this.meleeCooldown > 0) return false;
    this.meleeCooldown = MELEE_COOLDOWN;
    this.trailSkill = false;
    this.trailTimer = TRAIL_DURATION_MELEE_S;
    sfx.attackSwing();
    return true;
  }

  getMeleeHitbox(): { center: THREE.Vector3; radius: number; damage: number } {
    const center = this.position.clone().addScaledVector(this.facing, MELEE_RANGE * 0.6);
    return { center, radius: MELEE_RANGE, damage: MELEE_DAMAGE };
  }

  useSkill(index: number, sfx: GameAudio): "slash" | "dash" | "ward" | null {
    if (this.skillCooldowns[index]! > 0) return null;
    sfx.skillCast();
    if (index === 0) {
      this.skillCooldowns[0] = SKILL_COOLDOWNS.slash;
      this.trailSkill = true;
      this.trailTimer = TRAIL_DURATION_SKILL_S;
      return "slash";
    }
    if (index === 1) {
      this.skillCooldowns[1] = SKILL_COOLDOWNS.dash;
      this.trailSkill = true;
      this.trailTimer = TRAIL_DURATION_SKILL_S;
      this.position.addScaledVector(this.facing, 4);
      this.invulnTimer = 0.35;
      return "dash";
    }
    if (index === 2) {
      this.skillCooldowns[2] = SKILL_COOLDOWNS.ward;
      this.wardActive = true;
      this.wardTimer = 3;
      return "ward";
    }
    return null;
  }

  getSkillDamage(skill: "slash" | "dash"): number {
    return SKILL_DAMAGE[skill];
  }

  takeDamage(amount: number, sfx: GameAudio): void {
    if (this.invulnTimer > 0) return;
    const reduced = this.wardActive ? amount * 0.4 : amount;
    this.hp = Math.max(0, this.hp - reduced);
    sfx.playerHurt();
    this.invulnTimer = 0.4;
  }

  isDead(): boolean {
    return this.hp <= 0;
  }
}