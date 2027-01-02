import * as THREE from "three";
import { applyMinibossVisuals } from "./minibossStyle";
import type { MeshFactory } from "./types";

const lowPolyMat = (color: number, emissive = 0x000000, emissiveIntensity = 0) =>
  new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    emissive,
    emissiveIntensity,
  });

export class ProceduralMeshes implements MeshFactory {
  createPlayerMesh(): THREE.Group {
    const g = new THREE.Group();
    g.name = "player_mesh_root";

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.5, 4, 8),
      lowPolyMat(0x4a6fa5),
    );
    body.position.y = 0.85;
    body.name = "player_body";
    g.add(body);

    const cloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 0.7, 6),
      lowPolyMat(0x2c1810),
    );
    cloak.position.set(0, 0.95, -0.1);
    cloak.rotation.x = 0.15;
    cloak.name = "player_cloak";
    g.add(cloak);

    const head = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      lowPolyMat(0xd4a574),
    );
    head.position.y = 1.45;
    head.name = "player_head";
    g.add(head);

    const sword = new THREE.Group();
    sword.name = "player_weapon";
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.6, 0.12),
      lowPolyMat(0xb8c4d0),
    );
    blade.position.set(0.45, 1.0, 0.2);
    blade.rotation.z = -0.4;
    sword.add(blade);
    g.add(sword);

    return g;
  }

  createEnemyMesh(variant: "thrall" | "knight" | "miniboss"): THREE.Group {
    const g = new THREE.Group();
    const meshVariant = variant === "miniboss" ? "knight" : variant;
    g.name = `enemy_${variant}`;

    if (meshVariant === "thrall") {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.35, 1.0, 6),
        lowPolyMat(0x5c4033),
      );
      body.position.y = 0.5;
      g.add(body);
      const skull = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.25, 0),
        lowPolyMat(0x8b7355),
      );
      skull.position.y = 1.15;
      g.add(skull);
    } else {
      const isBoss = variant === "miniboss";
      const bodyColor = isBoss ? 0x4a1218 : 0x3d3d3d;
      const helmColor = isBoss ? 0x8b2030 : 0x6b6b6b;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isBoss ? 0.92 : 0.7, isBoss ? 1.35 : 1.1, isBoss ? 0.62 : 0.5),
        lowPolyMat(bodyColor),
      );
      body.position.y = isBoss ? 0.78 : 0.65;
      g.add(body);
      const helm = new THREE.Mesh(
        new THREE.ConeGeometry(isBoss ? 0.48 : 0.35, isBoss ? 0.52 : 0.4, 5),
        lowPolyMat(helmColor),
      );
      helm.position.y = isBoss ? 1.55 : 1.35;
      g.add(helm);
      const axe = new THREE.Mesh(
        new THREE.BoxGeometry(isBoss ? 0.72 : 0.5, 0.08, 0.15),
        lowPolyMat(0x4a3728),
      );
      axe.position.set(isBoss ? 0.62 : 0.5, isBoss ? 1.05 : 0.9, 0);
      g.add(axe);
      if (isBoss) {
        for (const side of [-1, 1]) {
          const pauldron = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 0.22, 0.4),
            lowPolyMat(0x6b1824),
          );
          pauldron.position.set(side * 0.55, 1.15, 0);
          g.add(pauldron);
        }
      }
    }
    if (variant === "miniboss") applyMinibossVisuals(g);
    return g;
  }

  createWeaponTrailMesh(): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.55),
      new THREE.MeshBasicMaterial({
        color: 0xd4f0ff,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    m.name = "weapon_trail";
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  createGroundTile(variant: number): THREE.Mesh {
    const colors = [0x4d7a48, 0x456b42, 0x3d6240, 0x5c6b44];
    const h = 0.15 + (variant % 3) * 0.02;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, h, 2),
      lowPolyMat(colors[variant % colors.length]!),
    );
    mesh.position.y = -h / 2;
    mesh.receiveShadow = true;
    mesh.name = "ground_tile";
    return mesh;
  }

  createProp(type: "rock" | "barrel" | "torch" | "ruin"): THREE.Group {
    const g = new THREE.Group();
    g.name = `prop_${type}`;
    switch (type) {
      case "rock": {
        const r = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.3, 0),
          lowPolyMat(0x5a5a5a),
        );
        r.position.y = 0.25;
        g.add(r);
        break;
      }
      case "barrel": {
        const b = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.38, 0.7, 8),
          lowPolyMat(0x6b4423),
        );
        b.position.y = 0.35;
        g.add(b);
        break;
      }
      case "torch": {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.06, 0.8, 4),
          lowPolyMat(0x3d2817),
        );
        pole.position.y = 0.4;
        g.add(pole);
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.25, 5),
          lowPolyMat(0xff8833, 0xff5500, 0.4),
        );
        flame.position.y = 0.9;
        g.add(flame);
        break;
      }
      case "ruin": {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.6, 1.0),
          lowPolyMat(0x6b6560),
        );
        block.position.y = 0.3;
        g.add(block);
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 1.4, 0.35),
          lowPolyMat(0x7a746e),
        );
        pillar.position.set(0.5, 0.7, 0);
        g.add(pillar);
        break;
      }
    }
    return g;
  }
}