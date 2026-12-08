// Helpers d'affichage pour les dossiers (couleurs de statut, flags JSON).

// Valeurs possibles (statut = colonnes du tableau, type = labels usuels)
export const STATUTS_DOSSIER = [
  "Nouveau",
  "Opportunité",
  "Devis",
  "Relance",
  "Négociation",
  "Devis signé / Validé",
  "Prêt à poser",
  "Clos",
  "Perdu",
  "SAV",
];
// « Mixte » : dossier qui regroupe des travaux de plusieurs métiers (ex.
// rideaux + fauteuil) — posé automatiquement depuis les lignes « Travaux ».
export const TYPES_INTERVENTION = ["Autre", "Tapisserie", "Rideaux", "Atelier", "Mixte"];

// Étiquettes (flags) proposées partout (formulaire, liste, fiche), rangées par
// famille. Les familles « à étapes » sont chronologiques et exclusives : un
// dossier n'a qu'une étape à la fois (cocher l'une retire les autres).
// L'ancien statut « En atelier » est devenu l'étiquette « Atelier » (le
// dossier reste en « Devis signé / Validé »). Les anciens flags restent
// affichés là où ils sont posés.
export const FLAG_ATELIER = "Atelier";
export const FLAG_A_LANCER_ATELIER = "À lancer en atelier";

export type FlagGroupe = { titre: string; etapes: boolean; flags: string[] };
export const FLAG_GROUPES: FlagGroupe[] = [
  {
    titre: "Priorité · paiement",
    etapes: false,
    flags: ["Urgent", "Acompte versé", "Payé", "À relancer", "Attente client"],
  },
  {
    titre: "Tissu",
    etapes: true,
    flags: ["Tissu à commander", "Tissu en attente", "Tissu reçu"],
  },
  {
    titre: "Avancement",
    etapes: true,
    flags: [FLAG_A_LANCER_ATELIER, FLAG_ATELIER, "Pose à prévoir", "À livrer"],
  },
];

export const FLAGS_PREDEF = FLAG_GROUPES.flatMap((g) => g.flags);

// Famille à étapes d'une étiquette (null si l'étiquette est libre).
// `groupes` = liste en base (Gérer les étiquettes) ; par défaut la liste d'origine.
export function groupeEtapes(
  flag: string,
  groupes: FlagGroupe[] = FLAG_GROUPES
): FlagGroupe | null {
  return groupes.find((g) => g.etapes && g.flags.includes(flag)) ?? null;
}

// Ajoute une étiquette en retirant les autres étapes de sa famille.
export function ajouterFlag(
  flags: string[],
  flag: string,
  groupes: FlagGroupe[] = FLAG_GROUPES
): string[] {
  const g = groupeEtapes(flag, groupes);
  const reste = g ? flags.filter((f) => !g.flags.includes(f)) : flags.filter((f) => f !== flag);
  return [...reste, flag];
}

// Garde au plus une étape par famille (la dernière posée l'emporte).
export function normaliserFlags(flags: string[], groupes: FlagGroupe[] = FLAG_GROUPES): string[] {
  let out: string[] = [];
  for (const f of flags.map((s) => s.trim()).filter(Boolean)) out = ajouterFlag(out, f, groupes);
  return out;
}

// Étiquettes protégées (non supprimables) : lues par la charge atelier,
// le rétroplanning et le filtre « Atelier ».
export const FLAGS_PROTEGES = [FLAG_ATELIER];

// Teinte par défaut d'une étiquette ajoutée, selon sa famille.
export const FAMILLE_TINT: Record<string, string> = {
  "Priorité · paiement": "bg-amber-100 text-amber-800",
  Tissu: "bg-orange-100 text-orange-800",
  Avancement: "bg-sky-100 text-sky-800",
};

// Teinte des chips d'étiquette selon leur sens (défaut : gris neutre lisible).
export const FLAG_TINT: Record<string, string> = {
  Urgent: "bg-red-100 text-red-800",
  "À relancer": "bg-amber-100 text-amber-800",
  "Acompte versé": "bg-emerald-100 text-emerald-800",
  Payé: "bg-emerald-100 text-emerald-800",
  "Attente client": "bg-orange-100 text-orange-800",
  "Tissu à commander": "bg-orange-100 text-orange-800",
  "Tissu en attente": "bg-orange-100 text-orange-800",
  "Tissu reçu": "bg-emerald-100 text-emerald-800",
  [FLAG_A_LANCER_ATELIER]: "bg-sky-100 text-sky-800",
  Atelier: "bg-violet-100 text-violet-800",
  "Pose à prévoir": "bg-sky-100 text-sky-800",
  "À livrer": "bg-sky-100 text-sky-800",
  "Pas intéressant": "bg-slate-100 text-slate-600",
  Rideaux: "bg-blue-100 text-blue-800",
};
export const flagChipCls = (f: string, groupes?: FlagGroupe[]) =>
  FLAG_TINT[f] ||
  FAMILLE_TINT[groupes?.find((g) => g.flags.includes(f))?.titre ?? ""] ||
  "bg-secondary text-secondary-foreground";

// Statut fusionné : les anciens « Devis signé » et « Validé » sont regroupés
// dans une seule colonne du tableau, sans migration en base (normalisé à
// l'affichage). Toute lecture de statut doit passer par cette fonction.
export const STATUT_DEVIS_VALIDE = "Devis signé / Validé";

// Statuts en base regroupés sous un même libellé (« Lead » est fondu dans
// « Opportunité »).
export const STATUTS_ALIAS: Record<string, string[]> = {
  [STATUT_DEVIS_VALIDE]: [STATUT_DEVIS_VALIDE, "Devis signé", "Validé"],
  Opportunité: ["Opportunité", "Lead"],
};

export function normalizeStatut(statut: string): string {
  if (statut === "Devis signé" || statut === "Validé") {
    return STATUT_DEVIS_VALIDE;
  }
  if (statut === "Lead") return "Opportunité";
  return statut;
}

// Valeurs en base correspondant à un statut affiché (pour filtrer).
export function statutsEnBase(statut: string): string[] {
  return STATUTS_ALIAS[statut] ?? [statut];
}

// Couleur du badge selon le statut réel utilisé en base.
export function statutClasses(statut: string): string {
  switch (statut) {
    case "Devis signé / Validé":
    case "Devis signé":
      return "bg-teal-100 text-teal-800";
    case "Perdu":
      return "bg-rose-100 text-rose-700";
    case "Validé":
      return "bg-blue-100 text-blue-800";
    case "Prêt à poser":
      return "bg-violet-100 text-violet-800";
    case "Clos":
      return "bg-emerald-100 text-emerald-800";
    case "Nouveau":
      return "bg-zinc-100 text-zinc-700";
    default:
      return "bg-zinc-100 text-zinc-700";
  }
}

// Teinte de marque (variable CSS --brand-*) associée à chaque colonne/statut du
// tableau. Sert à colorer le bandeau de colonne et le liseré des cartes, dans la
// palette de la refonte visuelle (voir app/globals.css).
const STATUT_TINTS: Record<string, string> = {
  Nouveau: "--brand-purple",
  Lead: "--brand-blue",
  Opportunité: "--brand-violet",
  Devis: "--brand-purple",
  Relance: "--brand-orange",
  Négociation: "--brand-pink",
  "Devis signé / Validé": "--brand-green",
  "Devis signé": "--brand-green",
  Validé: "--brand-green",
  "Prêt à poser": "--brand-violet",
  Clos: "--brand-green",
  Perdu: "--brand-pink",
  SAV: "--brand-blue",
};

// Renvoie une teinte utilisable en CSS (« hsl(var(--brand-x)) ») pour un statut.
export function statutTint(statut: string): string {
  return `hsl(var(${STATUT_TINTS[statut] ?? "--brand-purple"}))`;
}

// Couleur de fond (pastel) et de bordure par étiquette, pour teinter les
// cartes du tableau.
// Palette « poudrée » cohérente : même clarté et faible saturation pour toutes
// les teintes (une seule famille), avec des complémentaires choisies —
//   corail (Urgent) ↔ sauge/teal (Payé/Acompte) ; ocre (À relancer) ↔ lavande
//   (Rideaux) ; bleu ardoise (Atelier) ; gris neutre (Pas int.).
// Fond très clair (~L95 %), bordure assortie plus soutenue (~L72 %).
// Fonds plus intenses (pastels soutenus, teintés vers la bordure), bordures
// inchangées pour garder le repère couleur.
const FLAG_COLORS: Record<string, { bg: string; border: string }> = {
  Urgent: { bg: "#f2d3cf", border: "#e0a49c" }, // corail
  "À relancer": { bg: "#eedfc2", border: "#d9bd87" }, // ocre
  Payé: { bg: "#d2e0d1", border: "#a4c0a2" }, // sauge
  "Acompte versé": { bg: "#c8dfdc", border: "#8fbeb8" }, // teal doux
  Rideaux: { bg: "#d6d3e6", border: "#aca7cd" }, // lavande
  Atelier: { bg: "#ced9e7", border: "#9bb2cd" }, // bleu ardoise
  "Pas intéressant": { bg: "#d7dbde", border: "#b0b7bd" }, // gris froid
  "Tissu à commander": { bg: "#f0dccb", border: "#dcb08c" }, // abricot
  "Tissu en attente": { bg: "#f0dccb", border: "#dcb08c" }, // abricot
  "Tissu reçu": { bg: "#d2e0d1", border: "#a4c0a2" }, // sauge
  "À lancer en atelier": { bg: "#cfe0ea", border: "#98bdd2" }, // bleu ciel
  "Attente client": { bg: "#f0dccb", border: "#dcb08c" }, // abricot
  "Pose à prévoir": { bg: "#cfe0ea", border: "#98bdd2" }, // bleu ciel
  "À livrer": { bg: "#cfe0ea", border: "#98bdd2" }, // bleu ciel
};

// Ordre de priorité : la première étiquette présente donne la bordure, et les
// (jusqu'à 3) premières composent le dégradé.
const FLAG_PRIORITY = [
  "Urgent",
  "À relancer",
  "Tissu à commander",
  "Tissu en attente",
  "Attente client",
  "À livrer",
  "Pose à prévoir",
  "Payé",
  "Acompte versé",
  "Atelier",
  "À lancer en atelier",
  "Tissu reçu",
  "Rideaux",
  "Pas intéressant",
];

// Style de la carte (tableau) selon ses étiquettes : fond laissé BLANC (le
// reflet « glass » est géré par les pseudo-éléments de la carte), on ne teinte
// plus que la bordure à la couleur de la première étiquette connue.
export function flagCardStyle(flags: string[]): {
  backgroundColor?: string;
  backgroundImage?: string;
  borderColor?: string;
} {
  const known = FLAG_PRIORITY.filter((f) => flags.includes(f));
  if (known.length === 0) return {};
  return { borderColor: FLAG_COLORS[known[0]].border };
}

// flags est stocké en texte JSON (ex: '["Urgent"]'). Parse tolérant.
export function parseFlags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}
