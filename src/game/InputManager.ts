import * as THREE from "three";

export type InputState = {
  move: THREE.Vector2;
  aimWorld: THREE.Vector3 | null;
  primaryAttack: boolean;
  skillKeys: boolean[];
  inventory: boolean;
  pointerDown: boolean;
};

export class InputManager {
  private keys = new Set<string>();
  pointer = new THREE.Vector2(-1, -1);
  pointerDown = false;
  rightPointerDown = false;
  private moveClickPending = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (["KeyW", "KeyA", "KeyS", "KeyD", "Space", "Escape"].includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    });
    canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) this.pointerDown = true;
      if (e.button === 2) {
        this.rightPointerDown = true;
        this.moveClickPending = true;
      }
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.pointerDown = false;
      if (e.button === 2) this.rightPointerDown = false;
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  getMoveVector(): THREE.Vector2 {
    const v = new THREE.Vector2();
    if (this.isDown("KeyW") || this.isDown("ArrowUp")) v.y -= 1;
    if (this.isDown("KeyS") || this.isDown("ArrowDown")) v.y += 1;
    if (this.isDown("KeyA") || this.isDown("ArrowLeft")) v.x -= 1;
    if (this.isDown("KeyD") || this.isDown("ArrowRight")) v.x += 1;
    if (v.lengthSq() > 0) v.normalize();
    return v;
  }

  getAimPoint(camera: THREE.Camera): THREE.Vector3 | null {
    if (this.pointer.x < -0.5 && this.pointer.y < -0.5) return null;
    this.raycaster.setFromCamera(this.pointer, camera);
    const target = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, target)) return null;
    return target;
  }

  consumeClickMoveTarget(camera: THREE.Camera): THREE.Vector3 | null {
    if (!this.moveClickPending) return null;
    this.moveClickPending = false;
    return this.getAimPoint(camera);
  }

  isPrimaryAttackHeld(): boolean {
    return this.pointerDown || this.isDown("Space");
  }

  consumePrimaryAttack(): boolean {
    return this.isPrimaryAttackHeld();
  }

  skillPressed(index: number): boolean {
    const codes = ["Digit1", "Digit2", "Digit3"];
    return this.isDown(codes[index] ?? "");
  }

  inventoryToggled(): boolean {
    return this.isDown("KeyI") || this.isDown("KeyC");
  }

  escapePressed(): boolean {
    return this.isDown("Escape");
  }
}