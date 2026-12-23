/**
 * Terrain de padel en perspective, vu depuis derrière ta vitre du fond.
 * Coordonnées en mètres : x 0 → 10, y 0 (chez toi) → 20 (chez eux), z = hauteur. Filet à y = 10.
 */
export type Point = readonly [x: number, y: number];
export type Camera = { project: (x: number, y: number, z?: number) => readonly [number, number, number]; width: number; height: number };

const WIDTH = 360;

/** `height` : hauteur de la caméra. Plus elle est haute, plus on voit la profondeur du terrain. */
export function makeCamera(height: number, back = 24, margin = 10): Camera {
  const focal = ((WIDTH - 2 * margin) / 10) * back;
  const raw = (x: number, y: number, z: number) => {
    const s = focal / (y + back);
    return [WIDTH / 2 + (x - 5) * s, (height - z) * s, s] as const;
  };
  const top = raw(0, 20, 3.2)[1] - 6;
  return {
    project: (x, y, z = 0) => {
      const [px, py, s] = raw(x, y, z);
      return [px, py - top, s] as const;
    },
    width: WIDTH,
    height: Math.round(raw(0, 0, 0)[1] - top + 12),
  };
}

export const poly = (cam: Camera, pts: readonly (readonly [number, number, number])[]) =>
  pts.map(([x, y, z]) => cam.project(x, y, z).slice(0, 2).map((n) => n.toFixed(1)).join(",")).join(" ");
