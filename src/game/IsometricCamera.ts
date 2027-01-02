import * as THREE from "three";

export class IsometricCamera {
  readonly camera: THREE.PerspectiveCamera;
  private target = new THREE.Vector3();
  private readonly baseOffset = new THREE.Vector3(14, 18, 14);
  private readonly shakeOffset = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 120);
    this.camera.position.set(14, 18, 14);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setShakeOffset(offset: THREE.Vector3): void {
    this.shakeOffset.copy(offset);
  }

  follow(playerPos: THREE.Vector3): void {
    this.target.copy(playerPos);
    this.camera.position.copy(playerPos).add(this.baseOffset).add(this.shakeOffset);
    this.camera.lookAt(this.target);
  }
}