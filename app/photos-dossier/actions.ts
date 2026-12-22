"use server";

// Photo de profil d'un dossier : version affichée dans le rond et suppression.
// L'envoi passe par /api/dossiers/[id]/photo (corps binaire, détourage).
import { del } from "@vercel/blob";

import { blobToken } from "@/lib/blob";
import { AFFICHAGES_PHOTO, type AffichagePhoto } from "@/lib/photo-dossier";
import { cheminsPhoto, ensurePhotosDossier } from "@/lib/photo-dossier-db";
import { sql } from "@/lib/raw-sql";
import { revalidateDossierViews } from "@/lib/revalidate";
import { utilisateurCourant } from "@/lib/session";

type Retour = { ok: true } | { ok: false; erreur: string };

export async function choisirAffichagePhoto(
  dossierId: number,
  affichage: AffichagePhoto
): Promise<Retour> {
  if (!(await utilisateurCourant())) return { ok: false, erreur: "Non connecté." };
  if (!AFFICHAGES_PHOTO.includes(affichage)) return { ok: false, erreur: "Version inconnue." };
  await ensurePhotosDossier();
  // N'accepte que les versions qui existent pour cette photo.
  const [r] = await sql`UPDATE dossier_photos SET affichage = ${affichage}
    WHERE dossier_id = ${dossierId}
      AND (${affichage} = 'photo'
        OR (${affichage} = 'detouree' AND detouree)
        OR (${affichage} = 'contour' AND contour_svg IS NOT NULL))
    RETURNING dossier_id`;
  if (!r) return { ok: false, erreur: "Version indisponible pour cette photo." };
  revalidateDossierViews(dossierId);
  return { ok: true };
}

export async function supprimerPhotoDossier(dossierId: number): Promise<Retour> {
  if (!(await utilisateurCourant())) return { ok: false, erreur: "Non connecté." };
  await ensurePhotosDossier();
  const [r] = await sql`DELETE FROM dossier_photos WHERE dossier_id = ${dossierId} RETURNING prefixe`;
  const token = blobToken();
  if (r && token) await del(cheminsPhoto(String(r.prefixe)), { token }).catch(() => {});
  revalidateDossierViews(dossierId);
  return { ok: true };
}
