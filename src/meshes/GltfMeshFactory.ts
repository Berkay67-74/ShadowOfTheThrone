import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ProceduralMeshes } from "./ProceduralMeshes";
import { applyMinibossVisuals } from "./minibossStyle";
import type { MeshFactory } from "./types";

const MODELS: Record<string, string> = {
  player: "/models/player.glb",
  enemy_thrall: "/models/enemy_thrall.glb",
  enemy_knight: "/models/enemy_knight.glb",
  throne: "/models/throne.glb",
  prop_rock: "/models/prop_rock.glb",
  prop_barrel: "/models/prop_barrel.glb",
  prop_torch: "/models/prop_torch.glb",
  prop_ruin: "/models/prop_ruin.glb",
};

function meshCount(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

function normalizeToGround(root: THREE.Object3D): void {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return;
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 4 || maxDim < 0.05) {
    const s = 1.8 / maxDim;
    root.scale.multiplyScalar(s);
  }
}

async function loadTemplate(url: string): Promise<THREE.Group | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;
    if (meshCount(root) === 0) {
      console.warn("[GltfMeshFactory] no meshes in", url);
      return null;
    }
    root.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.flatShading = true;
            m.side = THREE.FrontSide;
            m.needsUpdate = true;
          }
        }
      }
    });
    normalizeToGround(root);
    return root;
  } catch (e) {
    console.warn("[GltfMeshFactory] failed to load", url, e);
    return null;
  }
}

export type MeshFactoryMode = "gltf" | "procedural" | "mixed";

export async function createMeshFactory(): Promise<{
  factory: MeshFactory;
  mode: MeshFactoryMode;
}> {
  const fallback = new ProceduralMeshes();
  const templates: Partial<Record<keyof typeof MODELS, THREE.Group>> = {};
  await Promise.all(
    Object.entries(MODELS).map(async ([key, url]) => {
      templates[key as keyof typeof MODELS] = (await loadTemplate(url)) ?? undefined;
    }),
  );

  const loaded = Object.values(templates).filter(Boolean).length;
  if (loaded === 0) {
    return { factory: fallback, mode: "procedural" };
  }

  const mixed = loaded < Object.keys(MODELS).length;

  const factory: MeshFactory = {
    createPlayerMesh: () => {
      const t = templates.player;
      if (t) {
        const g = t.clone(true);
        g.name = "player_mesh_root";
        return g;
      }
      return fallback.createPlayerMesh();
    },
    createEnemyMesh: (variant) => {
      const key = variant === "thrall" ? "enemy_thrall" : "enemy_knight";
      const visual = variant;
      const t = templates[key];
      if (t) {
        const g = t.clone(true);
        g.name = `enemy_${visual}`;
        if (variant === "miniboss") applyMinibossVisuals(g);
        return g;
      }
      return fallback.createEnemyMesh(variant);
    },
    createWeaponTrailMesh: () => fallback.createWeaponTrailMesh(),
    createGroundTile: (v) => fallback.createGroundTile(v),
    createProp: (type) => {
      const key = `prop_${type}` as keyof typeof MODELS;
      const t = templates[key];
      if (t) {
        const g = t.clone(true);
        g.name = `prop_${type}`;
        return g;
      }
      return fallback.createProp(type);
    },
  };

  // throne is placed in World - export helper on factory via extended type
  (factory as MeshFactoryWithThrone).createThroneMesh = () => {
    const t = templates.throne;
    if (t) {
      const g = t.clone(true);
      g.name = "throne_prop_gltf";
      return g;
    }
    return fallback.createProp("ruin");
  };

  return { factory, mode: mixed ? "mixed" : "gltf" };
}

export type MeshFactoryWithThrone = MeshFactory & {
  createThroneMesh?: () => THREE.Group;
};