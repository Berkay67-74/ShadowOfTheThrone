import type * as THREE from "three";

/** Factory for procedural meshes — swap implementations when Blender assets arrive. */
export interface MeshFactory {
  createPlayerMesh(): THREE.Group;
  createEnemyMesh(variant: "thrall" | "knight" | "miniboss"): THREE.Group;
  createWeaponTrailMesh(): THREE.Mesh;
  createGroundTile(variant: number): THREE.Mesh;
  createProp(type: "rock" | "barrel" | "torch" | "ruin"): THREE.Group;
}