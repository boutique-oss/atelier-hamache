"use server";

// Actions du mode « Gérer les étiquettes » (menu d'étiquettes) : ajout et
// suppression. Chaque action renvoie la liste à jour pour le menu.
import { revalidatePath } from "next/cache";

import { FLAG_GROUPES, FLAGS_PROTEGES, type FlagGroupe } from "@/lib/dossiers";
import {
  ajouterEtiquetteDb,
  compterEtiquetteDb,
  listerGroupesEtiquettes,
  supprimerEtiquetteDb,
} from "@/lib/etiquettes-db";

type Retour = { ok: true; groupes: FlagGroupe[] } | { ok: false; erreur: string };

export async function ajouterEtiquette(famille: string, brut: string): Promise<Retour> {
  const nom = brut.replace(/\s+/g, " ").trim();
  if (!nom) return { ok: false, erreur: "Tapez un nom." };
  if (nom.length > 40) return { ok: false, erreur: "40 caractères maximum." };
  if (nom.toLowerCase().startsWith("piece:")) return { ok: false, erreur: "Nom réservé." };
  if (!FLAG_GROUPES.some((g) => g.titre === famille)) {
    return { ok: false, erreur: "Famille inconnue." };
  }
  const actuels = await listerGroupesEtiquettes();
  if (actuels.some((g) => g.flags.some((f) => f.toLowerCase() === nom.toLowerCase()))) {
    return { ok: false, erreur: "Cette étiquette existe déjà." };
  }
  try {
    await ajouterEtiquetteDb(famille, nom);
  } catch (e) {
    console.error("[etiquettes] ajout", e);
    return { ok: false, erreur: "Ajout impossible, réessayez." };
  }
  revalidatePath("/", "layout");
  return { ok: true, groupes: await listerGroupesEtiquettes() };
}

export async function supprimerEtiquette(nom: string): Promise<Retour> {
  if (FLAGS_PROTEGES.includes(nom)) {
    return { ok: false, erreur: "« Atelier » sert à la charge atelier : elle ne se supprime pas." };
  }
  try {
    await supprimerEtiquetteDb(nom);
  } catch (e) {
    console.error("[etiquettes] suppression", e);
    return { ok: false, erreur: "Suppression impossible, réessayez." };
  }
  revalidatePath("/", "layout");
  return { ok: true, groupes: await listerGroupesEtiquettes() };
}

export async function compterEtiquette(nom: string): Promise<number> {
  try {
    return await compterEtiquetteDb(nom);
  } catch {
    return 0;
  }
}
