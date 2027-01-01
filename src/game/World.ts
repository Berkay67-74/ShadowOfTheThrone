import * as THREE from "three";
import type { MeshFactory } from "@/meshes/types";
import type { MeshFactoryWithThrone } from "@/meshes/GltfMeshFactory";
import { ARENA_SIZE } from "./constants";

export class World {
  readonly scene: THREE.Scene;
  readonly colliders: THREE.Box3[] = [];

  constructor(meshFactory: MeshFactory) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2c2640);
    this.scene.fog = new THREE.Fog(0x2c2640, 32, 62);

    const hemi = new THREE.HemisphereLight(0x9eb4d4, 0x3d4a32, 0.5);
    this.scene.add(hemi);
    const amb = new THREE.AmbientLight(0xb8c4e0, 0.45);
    this.scene.add(amb);
    const sun = new THREE.DirectionalLight(0xffecd2, 1.05);
    sun.position.set(12, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    this.scene.add(sun);

    const moon = new THREE.DirectionalLight(0x6688cc, 0.35);
    moon.position.set(-8, 12, -10);
    this.scene.add(moon);

    const half = Math.floor(ARENA_SIZE / 2);
    const ground = new THREE.Group();
    ground.name = "arena_ground";
    for (let x = -half; x <= half; x++) {
      for (let z = -half; z <= half; z++) {
        const tile = meshFactory.createGroundTile((x + z) & 3);
        tile.position.set(x * 2, 0, z * 2);
        tile.castShadow = true;
        ground.add(tile);
      }
    }
    this.scene.add(ground);

    const thronePlatform = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.4, 4),
      new THREE.MeshLambertMaterial({ color: 0x4a3f55, flatShading: true }),
    );
    thronePlatform.position.set(0, 0.2, -10);
    thronePlatform.receiveShadow = true;
    thronePlatform.name = "throne_platform";
    this.scene.add(thronePlatform);

    const throneExt = meshFactory as MeshFactoryWithThrone;
    const throne =
      throneExt.createThroneMesh?.() ??
      (() => {
        const g = meshFactory.createProp("ruin");
        g.name = "throne_prop";
        return g;
      })();
    throne.position.set(0, 0, -11);
    throne.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.scene.add(throne);

    const props: Array<{ type: "rock" | "barrel" | "torch" | "ruin"; pos: [number, number, number] }> = [
      { type: "ruin", pos: [-8, 0, -4] },
      { type: "ruin", pos: [9, 0, 2] },
      { type: "rock", pos: [-5, 0, 6] },
      { type: "rock", pos: [6, 0, -2] },
      { type: "barrel", pos: [4, 0, 8] },
      { type: "barrel", pos: [-3, 0, -6] },
      { type: "torch", pos: [-7, 0, -10] },
      { type: "torch", pos: [7, 0, -10] },
      { type: "torch", pos: [0, 0, 10] },
    ];

    for (const p of props) {
      const g = meshFactory.createProp(p.type);
      g.position.set(...p.pos);
      g.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.scene.add(g);
      if (p.type === "rock" || p.type === "ruin" || p.type === "barrel") {
        const box = new THREE.Box3().setFromObject(g);
        this.colliders.push(box);
      }
    }

    const wallMat = new THREE.MeshLambertMaterial({ color: 0x3d3548, flatShading: true });
    const walls = [
      [0, 1, -half * 2 - 1, ARENA_SIZE * 2 + 4, 2, 1],
      [0, 1, half * 2 + 1, ARENA_SIZE * 2 + 4, 2, 1],
      [-half * 2 - 1, 1, 0, 1, 2, ARENA_SIZE * 2 + 4],
      [half * 2 + 1, 1, 0, 1, 2, ARENA_SIZE * 2 + 4],
    ] as const;
    for (const [x, y, z, w, h, d] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, y, z);
      wall.receiveShadow = true;
      this.scene.add(wall);
      this.colliders.push(new THREE.Box3().setFromObject(wall));
    }
  }

  clampPosition(pos: THREE.Vector3, radius = 0.4): void {
    const limit = ARENA_SIZE - 1;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);
    for (const box of this.colliders) {
      const center = new THREE.Vector3();
      box.getCenter(center);
      const size = new THREE.Vector3();
      box.getSize(size);
      const local = pos.clone().sub(center);
      const halfW = size.x / 2 + radius;
      const halfD = size.z / 2 + radius;
      if (Math.abs(local.x) < halfW && Math.abs(local.z) < halfD) {
        const overlapX = halfW - Math.abs(local.x);
        const overlapZ = halfD - Math.abs(local.z);
        if (overlapX < overlapZ) {
          pos.x += local.x > 0 ? overlapX : -overlapX;
        } else {
          pos.z += local.z > 0 ? overlapZ : -overlapZ;
        }
      }
    }
  }
}