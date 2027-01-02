import * as THREE from "three";
import { MINIBOSS_VISUAL_SCALE } from "@/game/constants";

/** Larger crimson-tinted silhouette so the courtyard guard reads unlike knights/thralls. */
export function applyMinibossVisuals(g: THREE.Group): void {
  g.scale.setScalar(MINIBOSS_VISUAL_SCALE);
  g.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const materials = Array.isArray(c.material) ? c.material : [c.material];
    const next: THREE.Material[] = [];
    for (const mat of materials) {
      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshLambertMaterial
      ) {
        const m = mat.clone();
        m.color.lerp(new THREE.Color(0x9a1c28), 0.5);
        if (m instanceof THREE.MeshStandardMaterial) {
          m.emissive.setHex(0x4a0a10);
          m.emissiveIntensity = 0.32;
          m.metalness = Math.min(1, m.metalness + 0.15);
        }
        next.push(m);
      } else {
        next.push(mat);
      }
    }
    c.material = next.length === 1 ? next[0]! : next;
  });
}