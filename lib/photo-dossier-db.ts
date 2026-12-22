// Photo de profil d'un dossier client : une seule par dossier. Les fichiers
// sont sur Vercel Blob (store PRIVÉ), servis par /api/dossiers/[id]/photo ;
// le contour SVG, léger, reste en base. Hors schéma Drizzle (SQL brut), table
// créée à la volée. Volontairement séparé de `documents` : ces images ne
// passent pas par la synchro avec le PC.
import { sql } from "@/lib/raw-sql";
import type { AffichagePhoto, PhotoDossier } from "@/lib/photo-dossier";

let pret: Promise<void> | null = null;

export function ensurePhotosDossier(): Promise<void> {
  if (!pret) {
    pret = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS dossier_photos (
        dossier_id bigint PRIMARY KEY REFERENCES dossiers(id) ON DELETE CASCADE,
        prefixe text NOT NULL,
        detouree boolean NOT NULL DEFAULT false,
        contour_svg text,
        affichage text NOT NULL DEFAULT 'detouree',
        cree_par text,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`;
    })().catch((e) => {
      pret = null;
      throw e;
    });
  }
  return pret;
}

// Fichiers d'une photo : tous sous le même préfixe, unique à chaque envoi.
export const FICHIERS_PHOTO = {
  photo: "photo.jpg",
  "photo-vignette": "photo-vignette.webp",
  detouree: "detouree.webp",
  "detouree-vignette": "detouree-vignette.webp",
} as const;

export const cheminsPhoto = (prefixe: string) =>
  Object.values(FICHIERS_PHOTO).map((f) => `${prefixe}/${f}`);

function versPhoto(r: Record<string, unknown>): PhotoDossier {
  return {
    // Le préfixe change à chaque envoi : sert de version pour le cache.
    version: String(r.prefixe).split("/").pop()!,
    detouree: Boolean(r.detouree),
    contour: Boolean(r.a_contour),
    affichage: String(r.affichage) as AffichagePhoto,
  };
}

// Toutes les photos (liste des dossiers) ou celle d'un seul dossier. Une
// erreur ici ne doit jamais empêcher d'afficher les dossiers.
export async function lirePhotosDossiers(id?: number): Promise<Map<number, PhotoDossier>> {
  try {
    await ensurePhotosDossier();
    const rows =
      id == null
        ? await sql`SELECT dossier_id, prefixe, detouree, affichage,
            contour_svg IS NOT NULL AS a_contour FROM dossier_photos`
        : await sql`SELECT dossier_id, prefixe, detouree, affichage,
            contour_svg IS NOT NULL AS a_contour FROM dossier_photos WHERE dossier_id = ${id}`;
    return new Map(rows.map((r) => [Number(r.dossier_id), versPhoto(r)]));
  } catch (e) {
    console.error("[photo dossier] lecture", e);
    return new Map();
  }
}
