// Transforme un masque de détourage (niveaux de gris 0-255) en contour SVG.
// 1) courbe de niveau à 50 % (« marching squares », position interpolée entre
//    deux pixels), 2) simplification (Douglas-Peucker), 3) lissage en courbes.
type Point = [number, number];
export type Cadre = { x: number; y: number; cote: number };

const SEUIL = 127.5;

// Segments par configuration des 4 coins (bits : HG=8, HD=4, BD=2, BG=1).
// Côtés : 0 haut, 1 droite, 2 bas, 3 gauche. L'intérieur est toujours du même
// côté du segment, ce qui permet de chaîner les segments bout à bout.
const SEGMENTS: Record<number, [number, number][]> = {
  1: [[3, 2]],
  2: [[2, 1]],
  3: [[3, 1]],
  4: [[1, 0]],
  5: [[3, 0], [1, 2]],
  6: [[2, 0]],
  7: [[3, 0]],
  8: [[0, 3]],
  9: [[0, 2]],
  10: [[0, 1], [2, 3]],
  11: [[0, 1]],
  12: [[1, 3]],
  13: [[1, 2]],
  14: [[2, 3]],
};

function boucles(masque: Uint8Array, l: number, h: number): Point[][] {
  // Hors de l'image = vide : un objet coupé par le bord reste un contour fermé.
  const v = (x: number, y: number) =>
    x < 0 || y < 0 || x >= l || y >= h ? 0 : masque[y * l + x];
  const suivant = new Map<number, { fin: number; p: Point }>();
  const L = l + 2;
  // Identifiant unique d'une arête de la grille (horizontale ou verticale).
  const arete = (x: number, y: number, cote: number) => {
    if (cote === 0) return ((y + 1) * L + x + 1) * 2;
    if (cote === 2) return ((y + 2) * L + x + 1) * 2;
    if (cote === 3) return ((y + 1) * L + x + 1) * 2 + 1;
    return ((y + 1) * L + x + 2) * 2 + 1;
  };
  const t = (a: number, b: number) => (SEUIL - a) / (b - a);

  for (let y = -1; y < h; y++) {
    for (let x = -1; x < l; x++) {
      const hg = v(x, y);
      const hd = v(x + 1, y);
      const bd = v(x + 1, y + 1);
      const bg = v(x, y + 1);
      const cas =
        (hg > SEUIL ? 8 : 0) | (hd > SEUIL ? 4 : 0) | (bd > SEUIL ? 2 : 0) | (bg > SEUIL ? 1 : 0);
      for (const [a, b] of SEGMENTS[cas] ?? []) {
        const p: Point =
          a === 0
            ? [x + t(hg, hd), y]
            : a === 2
              ? [x + t(bg, bd), y + 1]
              : a === 3
                ? [x, y + t(hg, bg)]
                : [x + 1, y + t(hd, bd)];
        suivant.set(arete(x, y, a), { fin: arete(x, y, b), p });
      }
    }
  }

  const res: Point[][] = [];
  for (const depart of [...suivant.keys()]) {
    const pts: Point[] = [];
    let cle = depart;
    let s = suivant.get(cle);
    while (s) {
      pts.push(s.p);
      suivant.delete(cle);
      cle = s.fin;
      s = suivant.get(cle);
    }
    if (pts.length > 2) res.push(pts);
  }
  return res;
}

function aire(p: Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s / 2);
}

function simplifier(p: Point[], tol: number): Point[] {
  // Boucle fermée : on coupe au point le plus éloigné du premier.
  let loin = 0;
  let max = -1;
  p.forEach(([x, y], i) => {
    const d = (x - p[0][0]) ** 2 + (y - p[0][1]) ** 2;
    if (d > max) [max, loin] = [d, i];
  });
  const garder = new Set([0, loin]);
  const pile: [number, number][] = [[0, loin], [loin, p.length]];
  while (pile.length) {
    const [a, b] = pile.pop()!;
    const [ax, ay] = p[a];
    const [bx, by] = p[b % p.length];
    const long = Math.hypot(bx - ax, by - ay) || 1e-9;
    let dMax = 0;
    let iMax = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - p[i][1]) - (ax - p[i][0]) * (by - ay)) / long;
      if (d > dMax) [dMax, iMax] = [d, i];
    }
    if (dMax > tol && iMax > 0) {
      garder.add(iMax);
      pile.push([a, iMax], [iMax, b]);
    }
  }
  return [...garder].sort((a, b) => a - b).map((i) => p[i]);
}

const n = (x: number) => String(Math.round(x * 10) / 10);

// Courbe passant par tous les points (Catmull-Rom → Bézier) ; les angles
// marqués (pieds, coins d'assise) restent droits.
function chemin(p: Point[]): string {
  const N = p.length;
  const angle = p.map((q, i) => {
    const a = p[(i + N - 1) % N];
    const b = p[(i + 1) % N];
    const u = [q[0] - a[0], q[1] - a[1]];
    const w = [b[0] - q[0], b[1] - q[1]];
    const cos = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(w[0], w[1]) || 1);
    return cos < 0.6;
  });
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < N; i++) {
    const p0 = p[(i + N - 1) % N];
    const p1 = p[i];
    const p2 = p[(i + 1) % N];
    const p3 = p[(i + 2) % N];
    // Poignées limitées au tiers du segment : pas de boucle parasite.
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const poignee = (dx: number, dy: number): Point => {
      const l = Math.hypot(dx, dy) || 1;
      return [(dx / l) * (seg / 3), (dy / l) * (seg / 3)];
    };
    const t1 = angle[i] ? poignee(p2[0] - p1[0], p2[1] - p1[1]) : poignee(p2[0] - p0[0], p2[1] - p0[1]);
    const j = (i + 1) % N;
    const t2 = angle[j] ? poignee(p2[0] - p1[0], p2[1] - p1[1]) : poignee(p3[0] - p1[0], p3[1] - p1[1]);
    d += `C${n(p1[0] + t1[0])} ${n(p1[1] + t1[1])} ${n(p2[0] - t2[0])} ${n(p2[1] - t2[1])} ${n(p2[0])} ${n(p2[1])}`;
  }
  return `${d}Z`;
}

// Contour complet (silhouette + ajours, ex. entre les pieds d'une chaise).
export function contourSvg(
  masque: Uint8Array,
  largeur: number,
  hauteur: number,
  cadre: Cadre
): string | null {
  const mini = largeur * hauteur * 0.0004;
  const chemins = boucles(masque, largeur, hauteur)
    .filter((b) => aire(b) > mini)
    .map((b) => simplifier(b, Math.max(largeur, hauteur) / 700))
    .filter((b) => b.length > 2)
    .map(chemin);
  if (chemins.length === 0) return null;
  const vb = [cadre.x, cadre.y, cadre.cote, cadre.cote].map(n).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path d="${chemins.join("")}" fill="none" stroke="#16324F" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
