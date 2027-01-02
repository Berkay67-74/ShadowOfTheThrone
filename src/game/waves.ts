import * as THREE from "three";
import { ARENA_SIZE } from "./constants";

export const TOTAL_WAVES = 6;

export type SpawnEnemyKind = "thrall" | "knight" | "miniboss";

export type WaveDef = {
  thralls: number;
  knights: number;
  miniboss: boolean;
};

/** Progressive mix; wave 6 is the courtyard mini-boss. */
export const WAVE_DEFS: readonly WaveDef[] = [
  { thralls: 4, knights: 0, miniboss: false },
  { thralls: 5, knights: 0, miniboss: false },
  { thralls: 4, knights: 1, miniboss: false },
  { thralls: 3, knights: 2, miniboss: false },
  { thralls: 2, knights: 3, miniboss: false },
  { thralls: 0, knights: 0, miniboss: true },
];

const EDGE_INSET = 3;
const HALF = ARENA_SIZE / 2 - EDGE_INSET;

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic edge spawn for a wave (no allocations in hot loop — called once per wave). */
export function buildWaveSpawns(waveNumber: number): Array<{ kind: SpawnEnemyKind; pos: THREE.Vector3 }> {
  const def = WAVE_DEFS[waveNumber - 1];
  if (!def) return [];

  const rnd = mulberry32(waveNumber * 7919 + 104729);
  const out: Array<{ kind: SpawnEnemyKind; pos: THREE.Vector3 }> = [];
  const pushAtEdge = (kind: SpawnEnemyKind) => {
    const side = Math.floor(rnd() * 4);
    const along = (rnd() * 2 - 1) * HALF;
    let x = 0;
    let z = 0;
    if (side === 0) {
      x = -HALF;
      z = along;
    } else if (side === 1) {
      x = HALF;
      z = along;
    } else if (side === 2) {
      x = along;
      z = -HALF;
    } else {
      x = along;
      z = HALF;
    }
    out.push({ kind, pos: new THREE.Vector3(x, 0, z) });
  };

  if (def.miniboss) {
    out.push({ kind: "miniboss", pos: new THREE.Vector3(0, 0, -HALF + 1) });
    return out;
  }

  for (let i = 0; i < def.thralls; i++) pushAtEdge("thrall");
  for (let i = 0; i < def.knights; i++) pushAtEdge("knight");
  return out;
}