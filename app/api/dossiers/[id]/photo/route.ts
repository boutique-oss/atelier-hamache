import { randomUUID } from "node:crypto";

import { del, get, put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";

import { blobToken } from "@/lib/blob";
import { traiterPhoto } from "@/lib/detourage";
import { PHOTO_TAILLE_MAX } from "@/lib/photo-dossier";
import { cheminsPhoto, ensurePhotosDossier, FICHIERS_PHOTO } from "@/lib/photo-dossier-db";
import { sql } from "@/lib/raw-sql";
import { revalidateDossierViews } from "@/lib/revalidate";
import { utilisateurCourant } from "@/lib/session";

export const dynamic = "force-dynamic";
// Détourage : quelques secondes, un peu plus au premier appel (chargement).
export const maxDuration = 60;

const erreur = (error: string, status: number) => NextResponse.json({ error }, { status });
const lireId = (brut: string) => {
  const id = Number(brut);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Sert une version de la photo (?variante=), réservée aux utilisateurs
// connectés. L'URL change à chaque nouvelle photo : le navigateur peut la garder.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await utilisateurCourant())) return erreur("Non connecté.", 401);
  const id = lireId(params.id);
  if (!id) return erreur("Dossier invalide.", 400);
  await ensurePhotosDossier();
  const [row] = await sql`SELECT prefixe, contour_svg FROM dossier_photos WHERE dossier_id = ${id}`;
  if (!row) return erreur("Photo introuvable.", 404);

  const variante = req.nextUrl.searchParams.get("variante") ?? "photo";
  const telecharger = req.nextUrl.searchParams.get("download") === "1";
  const enTetes = (type: string, ext: string) => ({
    "Content-Type": type,
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${telecharger ? "attachment" : "inline"}; filename="dossier-${id}-${variante}.${ext}"`,
  });

  if (variante === "contour") {
    if (!row.contour_svg) return erreur("Contour introuvable.", 404);
    return new NextResponse(String(row.contour_svg), { headers: enTetes("image/svg+xml", "svg") });
  }
  if (!Object.hasOwn(FICHIERS_PHOTO, variante)) return erreur("Version inconnue.", 400);
  const token = blobToken();
  if (!token) return erreur("Stockage des fichiers non configuré.", 500);
  const fichier = FICHIERS_PHOTO[variante as keyof typeof FICHIERS_PHOTO];
  const res = await get(`${row.prefixe}/${fichier}`, { access: "private", token });
  if (!res || res.statusCode !== 200 || !res.stream) return erreur("Photo introuvable.", 404);
  const jpeg = fichier.endsWith(".jpg");
  return new NextResponse(res.stream, {
    headers: enTetes(jpeg ? "image/jpeg" : "image/webp", jpeg ? "jpg" : "webp"),
  });
}

// Reçoit la photo (corps brut, déjà réduite par le téléphone), la détoure et
// remplace la précédente.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return erreur("Non connecté.", 401);
  const id = lireId(params.id);
  if (!id) return erreur("Dossier invalide.", 400);
  const token = blobToken();
  if (!token) return erreur("Stockage des fichiers non configuré.", 500);

  const source = Buffer.from(await req.arrayBuffer());
  if (source.length === 0) return erreur("Photo vide.", 400);
  if (source.length > PHOTO_TAILLE_MAX) return erreur("Photo trop lourde.", 413);

  await ensurePhotosDossier();
  const [dossier] = await sql`SELECT 1 FROM dossiers WHERE id = ${id}`;
  if (!dossier) return erreur("Dossier introuvable.", 404);

  let t;
  try {
    t = await traiterPhoto(source);
  } catch (e) {
    console.error("[photo dossier] traitement", e);
    return erreur("Cette photo n'a pas pu être traitée. Réessayez avec une autre.", 422);
  }

  const prefixe = `profils/${id}/${randomUUID()}`;
  const envoyer = (nom: string, corps: Buffer, contentType: string) =>
    put(`${prefixe}/${nom}`, corps, { access: "private", token, contentType, addRandomSuffix: false });
  try {
    await Promise.all([
      envoyer(FICHIERS_PHOTO.photo, t.photo, "image/jpeg"),
      envoyer(FICHIERS_PHOTO["photo-vignette"], t.photoVignette, "image/webp"),
      ...(t.detouree
        ? [
            envoyer(FICHIERS_PHOTO.detouree, t.detouree.image, "image/webp"),
            envoyer(FICHIERS_PHOTO["detouree-vignette"], t.detouree.vignette, "image/webp"),
          ]
        : []),
    ]);
    const [avant] = await sql`SELECT prefixe FROM dossier_photos WHERE dossier_id = ${id}`;
    await sql`INSERT INTO dossier_photos
        (dossier_id, prefixe, detouree, contour_svg, affichage, cree_par)
      VALUES (${id}, ${prefixe}, ${t.detouree != null}, ${t.detouree?.contour ?? null},
        ${t.detouree ? "detouree" : "photo"}, ${utilisateur.nom ?? null})
      ON CONFLICT (dossier_id) DO UPDATE SET prefixe = excluded.prefixe,
        detouree = excluded.detouree, contour_svg = excluded.contour_svg,
        affichage = excluded.affichage, cree_par = excluded.cree_par, updated_at = now()`;
    if (avant) await del(cheminsPhoto(String(avant.prefixe)), { token }).catch(() => {});
  } catch (e) {
    console.error("[photo dossier] enregistrement", e);
    await del(cheminsPhoto(prefixe), { token }).catch(() => {});
    return erreur("Enregistrement impossible, réessayez.", 500);
  }
  revalidateDossierViews(id);
  return NextResponse.json({ ok: true, detouree: t.detouree != null });
}
