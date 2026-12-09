"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Folder, FolderInput, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  deplacerDocument,
  dossiersCibles,
  sousDossiersCibles,
  type DossierCible,
  type SousDossierCible,
} from "@/app/documents/fichiers-actions";
import { CATEGORIES_DOCUMENT, type CategorieDocument } from "@/lib/documents-categories";
import type { FichierListe } from "@/lib/documents-arbre";
import type { DocDossier } from "@/lib/documents-db";
import { cn } from "@/lib/utils";

// Panneau « Déplacer vers… » d'un fichier de l'explorateur Documents : choix
// du dossier client (celui-ci par défaut), puis de la catégorie ou du
// sous-dossier d'arrivée. Affiché dans le flux de la page (pas de fenêtre
// flottante) pour rester utilisable sur téléphone.

type Destination = { cat: CategorieDocument; sd: number | null };

const ACCENT = "#F26A21";

export function DeplacerDocument({
  fichier,
  dossierId,
  sousDossiers,
  onClose,
  onDone,
}: {
  fichier: FichierListe;
  dossierId: number;
  sousDossiers: DocDossier[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [dossiers, setDossiers] = useState<DossierCible[] | null>(null);
  const [cible, setCible] = useState(dossierId);
  const [sdCible, setSdCible] = useState<SousDossierCible[] | null>(sousDossiers);
  const [dest, setDest] = useState<Destination | null>(null);
  const [filtre, setFiltre] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let vivant = true;
    dossiersCibles()
      .then((d) => vivant && setDossiers(d))
      .catch(() => vivant && setDossiers([]));
    return () => {
      vivant = false;
    };
  }, []);

  // Sous-dossiers du dossier d'arrivée : ceux déjà chargés pour ce dossier,
  // sinon lus à la demande.
  useEffect(() => {
    setDest(null);
    if (cible === dossierId) {
      setSdCible(sousDossiers);
      return;
    }
    let vivant = true;
    setSdCible(null);
    sousDossiersCibles(cible)
      .then((s) => vivant && setSdCible(s))
      .catch(() => vivant && setSdCible([]));
    return () => {
      vivant = false;
    };
  }, [cible, dossierId, sousDossiers]);

  const enfants = useMemo(() => {
    const m = new Map<number | null, SousDossierCible[]>();
    for (const s of sdCible ?? []) m.set(s.parentId, [...(m.get(s.parentId) ?? []), s]);
    return m;
  }, [sdCible]);

  const dossiersFiltres = useMemo(() => {
    const mots = filtre
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const liste = (dossiers ?? []).filter((d) => {
      if (d.id === cible || mots.length === 0) return true;
      const t = `${d.id} ${d.nom} ${d.client}`
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
      return mots.every((m) => t.includes(m));
    });
    return liste;
  }, [dossiers, filtre, cible]);

  const estActuel = (cat: CategorieDocument, sd: number | null) =>
    cible === dossierId && fichier.categorie === cat && fichier.docDossierId === sd;

  const ligne = (cat: CategorieDocument, sd: number | null, libelle: string, profondeur: number, dossier: boolean) => {
    const actuel = estActuel(cat, sd);
    const choisi = dest?.cat === cat && dest.sd === sd;
    return (
      <button
        type="button"
        disabled={actuel}
        onClick={() => setDest({ cat, sd })}
        aria-pressed={choisi}
        style={{
          paddingLeft: `${0.5 + profondeur * 0.85}rem`,
          borderLeftColor: choisi ? ACCENT : "transparent",
        }}
        className={cn(
          "flex w-full items-center gap-2 border-l-2 py-1.5 pr-2 text-left text-sm transition-colors [@media(pointer:coarse)]:py-2.5",
          choisi ? "bg-foreground/[0.07] font-medium" : "hover:bg-foreground/5",
          actuel && "cursor-default text-muted-foreground hover:bg-transparent"
        )}
      >
        {dossier && <Folder size={14} aria-hidden className="shrink-0 text-muted-foreground" />}
        <span className="min-w-0 flex-1 truncate">{libelle}</span>
        {actuel && <span className="text-xs">emplacement actuel</span>}
      </button>
    );
  };

  const branche = (cat: CategorieDocument, parent: number | null, profondeur: number): React.ReactNode =>
    (enfants.get(parent) ?? [])
      .filter((s) => s.categorie === cat)
      .map((s) => (
        <li key={s.id}>
          {ligne(cat, s.id, s.nom, profondeur, true)}
          <ul>{branche(cat, s.id, profondeur + 1)}</ul>
        </li>
      ));

  const nomCible = dossiers?.find((d) => d.id === cible);
  const autreClient = cible !== dossierId;

  const valider = () => {
    if (!dest) return;
    setErreur(null);
    startTransition(async () => {
      const res = await deplacerDocument({
        id: fichier.id,
        dossierId: cible,
        categorie: dest.cat,
        docDossierId: dest.sd,
      });
      if (!res.ok) {
        setErreur(res.error);
        return;
      }
      onDone();
    });
  };

  return (
    <section
      aria-label={`Déplacer ${fichier.nom}`}
      className="space-y-3 rounded-lg border bg-card p-3"
    >
      <div className="flex items-start gap-2">
        <FolderInput size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm">
          Déplacer <span className="break-words font-medium">« {fichier.nom} »</span> vers…
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.07] [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
        >
          <X size={15} aria-hidden />
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label className="block text-xs text-muted-foreground">
          Chercher un dossier client
          <input
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            placeholder="Nom du dossier ou du client"
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground [@media(pointer:coarse)]:h-11"
          />
        </label>
        <label className="block text-xs text-muted-foreground">
          Dossier client
          <select
            value={cible}
            onChange={(e) => setCible(Number(e.target.value))}
            disabled={!dossiers}
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground [@media(pointer:coarse)]:h-11"
          >
            {!dossiers && <option value={cible}>Chargement…</option>}
            {dossiersFiltres.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nom || `Dossier ${d.id}`}
                {d.client ? ` — ${d.client}` : ""}
                {d.id === dossierId ? " (ce dossier)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="max-h-72 overflow-y-auto rounded-md border">
        {sdCible == null ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">Chargement des sous-dossiers…</p>
        ) : (
          <ul className="py-1">
            {CATEGORIES_DOCUMENT.map(({ cle, libelle }) => (
              <li key={cle}>
                {ligne(cle, null, libelle, 0, false)}
                <ul>{branche(cle, null, 1)}</ul>
              </li>
            ))}
          </ul>
        )}
      </div>

      {autreClient && dest && (
        <p className="text-xs text-muted-foreground">
          Le fichier quittera ce dossier et rejoindra « {nomCible?.nom || `Dossier ${cible}`} ».
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Annuler
        </Button>
        <Button type="button" size="sm" disabled={!dest || pending} onClick={valider}>
          {pending ? "Déplacement…" : "Déplacer ici"}
        </Button>
      </div>
    </section>
  );
}
