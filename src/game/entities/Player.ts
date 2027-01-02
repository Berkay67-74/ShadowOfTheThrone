import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import {
  MELEE_COOLDOWN,
  MELEE_DAMAGE,
  MELEE_RANGE,
  PLAYER_MAX_HP,
  PLAYER_SPEED,
  UPGRADE_HEAL_COST,
  UPGRADE_HEAL_FRAC,
  UPGRADE_HP_BONUS,
  UPGRADE_HP_BASE_COST,
  UPGRADE_HP_COST_STEP,
  UPGRADE_MELEE_BONUS,
  UPGRADE_MELEE_BASE_COST,
  UPGRADE_MELEE_COST_STEP,
  UPGRADE_SKILL_BASE_COST,
  UPGRADE_SKILL_CD_MUL,
  UPGRADE_SKILL_COST_STEP,
  UPGRADE_SPEED_BONUS,
  UPGRADE_SPEED_BASE_COST,
  UPGRADE_SPEED_COST_STEP,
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

  meleeDamageBonus = 0;
  moveSpeedBonus = 0;
  hpUpgradePurchases = 0;
  meleeUpgradePurchases = 0;
  speedUpgradePurchases = 0;
  skillUpgradePurchases: [number, number, number] = [0, 0, 0];
  private healBoughtThisScene = false;
  /** Per-slot multiplier on base skill cooldown (stacking per-skill reductions). */
  skillCooldownMul: [number, number, number] = [1, 1, 1];

  private trail: THREE.Mesh;
  private trailTimer = 0;
  private trailSkill = false;
  private readonly moveScratch = new THREE.Vector3();
  private readonly lookScratch = new THREE.Vector3();

  constructor(meshFactory: MeshFactory, scene: THREE.Scene) {
    this.group = meshFactory.createPlayerMesh();
    this.group.position.copy(this.position);
    scene.add(this.group);
    this.trail = meshFactory.createWeaponTrailMesh();
    this.trail.visible = false;
    scene.add(this.trail);
  }

  getMoveSpeed(): number {
    return PLAYER_SPEED + this.moveSpeedBonus;
  }

  getMeleeDamage(): number {
    return MELEE_DAMAGE + this.meleeDamageBonus;
  }

  getSkillBaseCooldown(index: number): number {
    const bases = [SKILL_COOLDOWNS.slash, SKILL_COOLDOWNS.dash, SKILL_COOLDOWNS.ward] as const;
    return bases[index]! * this.skillCooldownMul[index]!;
  }

  beginUpgradeScene(): void {
    this.healBoughtThisScene = false;
  }

  isHealBoughtThisScene(): boolean {
    return this.healBoughtThisScene;
  }

  getMaxHpUpgradeCost(): number {
    return UPGRADE_HP_BASE_COST + this.hpUpgradePurchases * UPGRADE_HP_COST_STEP;
  }

  getMeleeUpgradeCost(): number {
    return UPGRADE_MELEE_BASE_COST + this.meleeUpgradePurchases * UPGRADE_MELEE_COST_STEP;
  }

  getSpeedUpgradeCost(): number {
    return UPGRADE_SPEED_BASE_COST + this.speedUpgradePurchases * UPGRADE_SPEED_COST_STEP;
  }

  getSkillUpgradeCost(skillIndex: number): number {
    const n = this.skillUpgradePurchases[skillIndex] ?? 0;
    return UPGRADE_SKILL_BASE_COST + n * UPGRADE_SKILL_COST_STEP;
  }

  canBuyHealUpgrade(): boolean {
    return !this.healBoughtThisScene && this.hp < this.maxHp - 0.5;
  }

  upgradeMaxHp(): boolean {
    const cost = this.getMaxHpUpgradeCost();
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.hpUpgradePurchases++;
    this.maxHp += UPGRADE_HP_BONUS;
    this.hp += UPGRADE_HP_BONUS;
    return true;
  }

  upgradeMeleeDamage(): boolean {
    const cost = this.getMeleeUpgradeCost();
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.meleeUpgradePurchases++;
    this.meleeDamageBonus += UPGRADE_MELEE_BONUS;
    return true;
  }

  reduceSkillCooldown(skillIndex: number): boolean {
    if (skillIndex < 0 || skillIndex > 2) return false;
    const cost = this.getSkillUpgradeCost(skillIndex);
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.skillUpgradePurchases[skillIndex]!++;
    this.skillCooldownMul[skillIndex] =
      this.skillCooldownMul[skillIndex]! * UPGRADE_SKILL_CD_MUL[skillIndex]!;
    return true;
  }

  upgradeMoveSpeed(): boolean {
    const cost = this.getSpeedUpgradeCost();
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.speedUpgradePurchases++;
    this.moveSpeedBonus += UPGRADE_SPEED_BONUS;
    return true;
  }

  upgradeHeal(): boolean {
    if (!this.canBuyHealUpgrade() || this.gold < UPGRADE_HEAL_COST) return false;
    this.gold -= UPGRADE_HEAL_COST;
    this.healBoughtThisScene = true;
    const add = this.maxHp * UPGRADE_HEAL_FRAC;
    this.hp = Math.min(this.maxHp, this.hp + add);
    return true;
  }

  areActionCooldownsIdle(): boolean {
    if (this.meleeCooldown > 0) return false;
    for (let i = 0; i < 3; i++) {
      if (this.skillCooldowns[i]! > 0) return false;
    }
    return true;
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
    this.moveScratch.set(moveInput.x, 0, moveInput.y);

    if (clickTarget) {
      this.moveTarget = clickTarget.clone();
    }

    if (this.moveTarget) {
      this.lookScratch.copy(this.moveTarget).sub(this.position);
      this.lookScratch.y = 0;
      const dist = this.lookScratch.length();
      if (dist > 0.35) {
        this.lookScratch.multiplyScalar(1 / dist);
        this.moveScratch.add(this.lookScratch);
        moving = true;
      } else {
        this.moveTarget = null;
      }
    }

    if (this.moveScratch.lengthSq() > 0) {
      this.moveScratch.normalize();
      const spd = this.getMoveSpeed();
      this.velocity.copy(this.moveScratch).multiplyScalar(spd);
      this.position.addScaledVector(this.velocity, dt);
      moving = true;
    } else {
      this.velocity.set(0, 0, 0);
    }

    if (aim) {
      this.lookScratch.copy(aim).sub(this.position);
      this.lookScratch.y = 0;
      if (this.lookScratch.lengthSq() > 0.01) {
        this.lookScratch.normalize();
        this.facing.copy(this.lookScratch);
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
    return { center, radius: MELEE_RANGE, damage: this.getMeleeDamage() };
  }

  useSkill(index: number, sfx: GameAudio): "slash" | "dash" | "ward" | null {
    if (this.skillCooldowns[index]! > 0) return null;
    sfx.skillCast();
    if (index === 0) {
      this.skillCooldowns[0] = this.getSkillBaseCooldown(0);
      this.trailSkill = true;
      this.trailTimer = TRAIL_DURATION_SKILL_S;
      return "slash";
    }
    if (index === 1) {
      this.skillCooldowns[1] = this.getSkillBaseCooldown(1);
      this.trailSkill = true;
      this.trailTimer = TRAIL_DURATION_SKILL_S;
      this.position.addScaledVector(this.facing, 4);
      this.invulnTimer = 0.35;
      return "dash";
    }
    if (index === 2) {
      this.skillCooldowns[2] = this.getSkillBaseCooldown(2);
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

  /** True while melee or skill weapon trail is still playing. */
  isCombatAnimActive(): boolean {
    return this.trailTimer > 0;
  }
}