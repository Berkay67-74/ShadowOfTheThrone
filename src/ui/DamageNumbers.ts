import * as THREE from "three";
import {
  DAMAGE_NUMBER_LIFETIME_S,
  DAMAGE_NUMBER_POOL_SIZE,
  DAMAGE_NUMBER_RISE_PX_S,
} from "@/game/constants";

type Slot = {
  el: HTMLSpanElement;
  life: number;
  x: number;
  y: number;
};

export class DamageNumbers {
  private readonly layer: HTMLDivElement;
  private readonly slots: Slot[] = [];
  private readonly world = new THREE.Vector3();
  private readonly projected = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.layer = document.createElement("div");
    this.layer.className = "pointer-events-none absolute inset-0 overflow-hidden z-[15]";
    parent.appendChild(this.layer);

    for (let i = 0; i < DAMAGE_NUMBER_POOL_SIZE; i++) {
      const el = document.createElement("span");
      el.className =
        "absolute font-display text-lg text-amber-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] opacity-0 select-none";
      el.style.willChange = "transform, opacity";
      this.layer.appendChild(el);
      this.slots.push({ el, life: 0, x: 0, y: 0 });
    }
  }

  spawn(
    amount: number,
    worldPos: THREE.Vector3,
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
  ): void {
    let slot: Slot | null = null;
    for (const s of this.slots) {
      if (s.life <= 0) {
        slot = s;
        break;
      }
    }
    if (!slot) slot = this.slots[0]!;

    this.world.copy(worldPos);
    this.world.y += 1.35;
    this.projected.copy(this.world).project(camera);
    const rect = canvas.getBoundingClientRect();
    const px = rect.left + ((this.projected.x + 1) * 0.5) * rect.width;
    const py = rect.top + ((-this.projected.y + 1) * 0.5) * rect.height;

    slot.life = DAMAGE_NUMBER_LIFETIME_S;
    slot.x = px;
    slot.y = py;
    slot.el.textContent = String(Math.round(amount));
    slot.el.style.opacity = "1";
    slot.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) scale(1.1)`;
  }

  /** Immediately hide every pooled floater (reuse slots; no DOM removal). */
  hideAll(): void {
    for (const s of this.slots) {
      s.life = 0;
      s.el.style.opacity = "0";
      s.el.textContent = "";
    }
  }

  update(dt: number): void {
    for (const s of this.slots) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.y -= DAMAGE_NUMBER_RISE_PX_S * dt;
      const t = Math.max(0, s.life / DAMAGE_NUMBER_LIFETIME_S);
      const opacity = t < 0.25 ? t / 0.25 : 1;
      const scale = 1 + (1 - t) * 0.15;
      s.el.style.opacity = String(opacity);
      s.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) scale(${scale})`;
      if (s.life <= 0) s.el.style.opacity = "0";
    }
  }
}