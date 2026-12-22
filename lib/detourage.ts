// Détourage automatique d'une photo (fauteuil, canapé, rideau…), fait dans nos
// propres fonctions avec un modèle ouvert (voir modeles/LISEZMOI.md) : gratuit,
// sans clé et sans envoi des photos à un prestataire de détourage.
import path from "node:path";

import type { InferenceSession } from "onnxruntime-node";
import sharp from "sharp";

import { contourSvg, type Cadre } from "@/lib/contour-svg";

const TAILLE_MODELE = 1024;
const COTE_MAX = 1600;
const COTE_CONTOUR = 800;
const COTE_VIGNETTE = 256;

export type PhotoTraitee = {
  photo: Buffer; // JPEG redressé, 1600 px max
  photoVignette: Buffer; // carré, plein cadre
  // null quand aucun objet net n'a été trouvé : on garde la photo entière.
  detouree: { image: Buffer; vignette: Buffer; contour: string | null } | null;
};

let session: Promise<InferenceSession> | null = null;

function chargerModele(): Promise<InferenceSession> {
  if (!session) {
    session = import("onnxruntime-node")
      .then((ort) =>
        ort.InferenceSession.create(
          path.join(process.cwd(), "modeles", "detourage-isnet-int8.onnx")
        )
      )
      .catch((e) => {
        session = null;
        throw e;
      });
  }
  return session;
}

// Masque brut du modèle, 1024 × 1024, 0-255.
async function calculerMasque(photo: Buffer): Promise<Uint8Array> {
  const N = TAILLE_MODELE;
  const px = await sharp(photo).resize(N, N, { fit: "fill" }).removeAlpha().raw().toBuffer();
  let max = 1;
  for (const p of px) if (p > max) max = p;
  const entree = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) {
    for (let c = 0; c < 3; c++) entree[c * N * N + i] = px[i * 3 + c] / max - 0.5;
  }
  const [ort, s] = await Promise.all([import("onnxruntime-node"), chargerModele()]);
  const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", entree, [1, 3, N, N]) });
  const brut = res[s.outputNames[0]].data as Float32Array;

  // Contraste renforcé : supprime le voile semi-transparent autour de l'objet.
  const masque = new Uint8Array(N * N);
  for (let i = 0; i < masque.length; i++) {
    masque[i] = Math.round(255 * Math.min(1, Math.max(0, (brut[i] - 0.2) / 0.6)));
  }
  return masque;
}

// Ne garde que l'objet principal et ceux d'une taille comparable (≥ 15 %) :
// efface les petits éléments du décor. Renvoie la part de l'image occupée.
function garderObjets(masque: Uint8Array, l: number): number {
  const groupe = new Int32Array(masque.length);
  const tailles = [0];
  const pile: number[] = [];
  for (let i = 0; i < masque.length; i++) {
    if (groupe[i] || masque[i] < 64) continue;
    const g = tailles.length;
    let t = 0;
    groupe[i] = g;
    pile.push(i);
    while (pile.length) {
      const k = pile.pop()!;
      t++;
      const x = k % l;
      const voisins = [x > 0 ? k - 1 : -1, x < l - 1 ? k + 1 : -1, k - l, k + l];
      for (const v of voisins) {
        if (v >= 0 && v < masque.length && !groupe[v] && masque[v] >= 64) {
          groupe[v] = g;
          pile.push(v);
        }
      }
    }
    tailles.push(t);
  }
  const mini = tailles.reduce((a, b) => Math.max(a, b), 0) * 0.15;
  let gardes = 0;
  for (let i = 0; i < masque.length; i++) {
    if (tailles[groupe[i]] < mini || !groupe[i]) masque[i] = 0;
    else gardes++;
  }
  return gardes / masque.length;
}

// Carré centré sur l'objet, assez large pour qu'il tienne dans le rond.
function cadrer(masque: Uint8Array, l: number, h: number) {
  let x0 = l;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      if (masque[y * l + x] < 64) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const w = x1 - x0 + 1;
  const g = y1 - y0 + 1;
  const cote = Math.max(Math.hypot(w, g) * 0.95, Math.max(w, g) * 1.12);
  const cadre: Cadre = { x: x0 + w / 2 - cote / 2, y: y0 + g / 2 - cote / 2, cote };
  return { boite: { left: x0, top: y0, width: w, height: g }, cadre };
}

export async function traiterPhoto(source: Buffer): Promise<PhotoTraitee> {
  const { data: photo, info } = await sharp(source, { limitInputPixels: 50_000_000 })
    .rotate() // orientation du téléphone
    .resize(COTE_MAX, COTE_MAX, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 86 })
    .toBuffer({ resolveWithObject: true });
  const photoVignette = await sharp(photo)
    .resize(COTE_VIGNETTE, COTE_VIGNETTE, { fit: "cover" })
    .webp({ quality: 82 })
    .toBuffer();

  const masque = await calculerMasque(photo);
  if (garderObjets(masque, TAILLE_MODELE) < 0.01) {
    return { photo, photoVignette, detouree: null };
  }

  const redimensionner = (l: number, h: number) =>
    sharp(masque, { raw: { width: TAILLE_MODELE, height: TAILLE_MODELE, channels: 1 } })
      .resize(l, h, { fit: "fill" })
      .extractChannel(0)
      .raw()
      .toBuffer();

  // Image détourée, rognée au plus près de l'objet.
  const { width: L, height: H } = info;
  const alpha = await redimensionner(L, H);
  const { boite } = cadrer(alpha, L, H);
  const complete = await sharp(photo)
    .joinChannel(alpha, { raw: { width: L, height: H, channels: 1 } })
    .png({ compressionLevel: 1 })
    .toBuffer();
  const image = await sharp(complete).extract(boite).webp({ quality: 88 }).toBuffer();

  // Vignette carrée transparente : l'objet entier tient dans le rond.
  const { cadre: c } = cadrer(alpha, L, H);
  const dedans = Math.max(1, Math.round((Math.max(boite.width, boite.height) / c.cote) * COTE_VIGNETTE));
  const petit = await sharp(image)
    .resize(dedans, dedans, { fit: "inside" })
    .png()
    .toBuffer();
  const vignette = await sharp({
    create: { width: COTE_VIGNETTE, height: COTE_VIGNETTE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: petit, gravity: "centre" }])
    .webp({ quality: 84 })
    .toBuffer();

  // Contour vectoriel, calculé sur un masque réduit.
  const k = Math.min(1, COTE_CONTOUR / Math.max(L, H));
  const lc = Math.round(L * k);
  const hc = Math.round(H * k);
  const reduit = await redimensionner(lc, hc);
  const contour = contourSvg(reduit, lc, hc, cadrer(reduit, lc, hc).cadre);

  return { photo, photoVignette, detouree: { image, vignette, contour } };
}
