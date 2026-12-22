// Photo de profil d'un dossier : types partagés client / serveur.
export const AFFICHAGES_PHOTO = ["detouree", "photo", "contour"] as const;
export type AffichagePhoto = (typeof AFFICHAGES_PHOTO)[number];

export type PhotoDossier = {
  version: string;
  detouree: boolean; // une version détourée existe
  contour: boolean; // un contour SVG existe
  affichage: AffichagePhoto; // version montrée dans le rond
};

// Limite d'une requête vers une fonction Vercel : 4,5 Mo.
export const PHOTO_TAILLE_MAX = 4 * 1024 * 1024;

export function urlPhoto(
  dossierId: number,
  p: PhotoDossier,
  affichage: AffichagePhoto,
  vignette = false
): string {
  const variante = vignette && affichage !== "contour" ? `${affichage}-vignette` : affichage;
  return `/api/dossiers/${dossierId}/photo?variante=${variante}&v=${p.version}`;
}
