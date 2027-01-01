import * as THREE from "three";

export class IsometricCamera {
  readonly camera: THREE.PerspectiveCamera;
  private target = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 120);
    this.camera.position.set(14, 18, 14);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  follow(playerPos: THREE.Vector3): void {
    this.target.copy(playerPos);
    const offset = new THREE.Vector3(14, 18, 14);
    this.camera.position.copy(playerPos).add(offset);
    this.camera.lookAt(this.target);
  }
}