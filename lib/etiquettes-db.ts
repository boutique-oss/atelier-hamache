// Liste des étiquettes (flags) en base, modifiable depuis le menu
// « Gérer les étiquettes » (ajout / suppression). Les trois familles et leur
// caractère « à étapes » restent fixes (lib/dossiers.ts FLAG_GROUPES) ; seule
// la liste des étiquettes de chaque famille vit en base.
// Table créée à la volée et remplie avec la liste d'origine (SQL brut).
import { sql } from "@/lib/raw-sql";
import { FLAG_GROUPES, type FlagGroupe } from "@/lib/dossiers";

let pret: Promise<void> | null = null;

export function ensureEtiquettes(): Promise<void> {
  if (!pret) {
    pret = (async () => {
      const [r] = await sql`SELECT to_regclass('public.etiquettes') AS t`;
      if (r?.t) return;
      await sql`CREATE TABLE IF NOT EXISTS etiquettes (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        nom text NOT NULL,
        famille text NOT NULL,
        ordre integer NOT NULL DEFAULT 0,
        created_at timestamptz DEFAULT now()
      )`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS etiquettes_nom_key ON etiquettes (lower(nom))`;
      // Remplissage initial : la liste d'origine, dans l'ordre.
      for (const g of FLAG_GROUPES) {
        for (const [i, nom] of g.flags.entries()) {
          await sql`INSERT INTO etiquettes (nom, famille, ordre)
            VALUES (${nom}, ${g.titre}, ${i}) ON CONFLICT DO NOTHING`;
        }
      }
    })().catch((e) => {
      pret = null;
      throw e;
    });
  }
  return pret;
}

// Familles avec leurs étiquettes en base (ordre d'ajout). En cas d'erreur de
// lecture, on retombe sur la liste d'origine pour ne rien casser.
export async function listerGroupesEtiquettes(): Promise<FlagGroupe[]> {
  try {
    await ensureEtiquettes();
    const rows = await sql`SELECT nom, famille FROM etiquettes ORDER BY ordre, id`;
    return FLAG_GROUPES.map((g) => ({
      ...g,
      flags: rows.filter((r) => r.famille === g.titre).map((r) => String(r.nom)),
    }));
  } catch (e) {
    console.error("[etiquettes] lecture", e);
    return FLAG_GROUPES;
  }
}

export async function ajouterEtiquetteDb(famille: string, nom: string): Promise<void> {
  await ensureEtiquettes();
  const [m] = await sql`SELECT coalesce(max(ordre), -1) + 1 AS o FROM etiquettes
    WHERE famille = ${famille}`;
  await sql`INSERT INTO etiquettes (nom, famille, ordre)
    VALUES (${nom}, ${famille}, ${Number(m?.o ?? 0)})`;
}

// Retire l'étiquette de la liste ET de tous les dossiers qui la portent.
export async function supprimerEtiquetteDb(nom: string): Promise<void> {
  await ensureEtiquettes();
  await sql`DELETE FROM etiquettes WHERE lower(nom) = lower(${nom})`;
  await sql`UPDATE dossiers SET
      flags = (SELECT coalesce(jsonb_agg(t.e ORDER BY t.i), '[]'::jsonb)
               FROM jsonb_array_elements_text(flags::jsonb) WITH ORDINALITY AS t(e, i)
               WHERE t.e <> ${nom})::text,
      updated_at = now()
    WHERE CASE WHEN left(ltrim(flags), 1) = '[' THEN flags::jsonb ? ${nom} ELSE false END`;
}

// Nombre de dossiers portant l'étiquette (message de confirmation).
export async function compterEtiquetteDb(nom: string): Promise<number> {
  const [r] = await sql`SELECT count(*)::int AS n FROM dossiers
    WHERE CASE WHEN left(ltrim(flags), 1) = '[' THEN flags::jsonb ? ${nom} ELSE false END`;
  return Number(r?.n ?? 0);
}
