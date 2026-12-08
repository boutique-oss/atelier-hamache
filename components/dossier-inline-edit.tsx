"use client";

import { useState, useTransition } from "react";
import { ArrowDown, Check } from "lucide-react";

import { setFlagsDossier, setStatutDossier } from "@/app/(main)/dossiers/actions";
import {
  ajouterFlag,
  FLAG_GROUPES,
  FLAGS_PREDEF,
  flagChipCls,
  statutClasses,
} from "@/lib/dossiers";
import { isPieceFlag } from "@/lib/piece-classifier";

// Sélecteur de statut auto-enregistré (pilule colorée). Utilisé dans la ligne
// de tableau (desktop) et dans la carte dossier (mobile).
export function StatutSelect({
  id,
  statut,
  statutOptions,
}: {
  id: number;
  statut: string;
  statutOptions: string[];
}) {
  const [curStatut, setCurStatut] = useState(statut);
  const [pending, startTransition] = useTransition();

  // Statut connu mais absent de la liste (ex. valeur héritée) → on l'ajoute.
  const options = statutOptions.includes(curStatut)
    ? statutOptions
    : [curStatut, ...statutOptions];

  function changeStatut(next: string) {
    setCurStatut(next);
    startTransition(() => setStatutDossier(id, next));
  }

  return (
    <select
      value={curStatut}
      onChange={(e) => changeStatut(e.target.value)}
      disabled={pending}
      className={`cursor-pointer appearance-none rounded-full border-0 px-2.5 py-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${statutClasses(
        curStatut
      )}`}
    >
      {options.map((s) => (
        <option key={s} value={s} className="bg-background text-foreground">
          {s}
        </option>
      ))}
    </select>
  );
}

// Éditeur d'étiquettes (chips + menu de sélection), auto-enregistré. Réutilisé
// dans la ligne de tableau, la carte mobile et la fiche dossier.
// Menu rangé par famille (Priorité · paiement, Tissu, Avancement) ; les
// familles à étapes sont chronologiques et n'admettent qu'une étape à la fois.
export function FlagsEditor({
  id,
  flags,
}: {
  id: number;
  flags: string[];
}) {
  const [curFlags, setCurFlags] = useState<string[]>(flags);
  const [openFlags, setOpenFlags] = useState(false);
  const [filtre, setFiltre] = useState("");
  const [, startTransition] = useTransition();

  function save(next: string[]) {
    setCurFlags(next);
    startTransition(() => setFlagsDossier(id, next));
  }
  function toggleFlag(f: string) {
    save(curFlags.includes(f) ? curFlags.filter((x) => x !== f) : ajouterFlag(curFlags, f));
  }

  // Étiquettes posées hors des familles (libres / anciennes) : affichées à part.
  // Les flags techniques « piece: » (classification) sont exclus de l'affichage.
  const visibleFlags = curFlags.filter((f) => !isPieceFlag(f));
  const autres = visibleFlags.filter((f) => !FLAGS_PREDEF.includes(f));
  const q = filtre.trim().toLowerCase();
  const match = (f: string) => !q || f.toLowerCase().includes(q);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpenFlags((o) => !o)}
        className="flex min-h-[1.5rem] flex-wrap items-center gap-1 rounded-md text-left hover:opacity-80"
      >
        {visibleFlags.length === 0 ? (
          <span className="text-muted-foreground">+ flags</span>
        ) : (
          visibleFlags.map((f) => (
            <span
              key={f}
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${flagChipCls(
                f
              )}`}
            >
              {f}
            </span>
          ))
        )}
      </button>

      {openFlags && (
        <>
          {/* Voile pour fermer en cliquant à côté */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => { setOpenFlags(false); setFiltre(""); }}
          />
          <div className="absolute left-0 top-full z-20 mt-1 w-64 rounded-md border bg-background p-1.5 shadow-md">
            <input
              autoFocus
              value={filtre}
              onChange={(e) => setFiltre(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setOpenFlags(false)}
              placeholder="Filtrer…"
              className="mb-1 w-full rounded border border-input bg-background px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            {FLAG_GROUPES.map((g) => {
              const items = g.flags.filter(match);
              if (items.length === 0) return null;
              const posee = g.etapes ? g.flags.findIndex((f) => curFlags.includes(f)) : -1;
              const suivante =
                g.etapes && !q && posee >= 0 && posee < g.flags.length - 1
                  ? g.flags[posee + 1]
                  : null;
              return (
                <div key={g.titre} className="mt-1.5 first:mt-0">
                  <p className="px-1.5 pb-0.5 text-[11px] text-muted-foreground">
                    {g.titre}
                    {g.etapes ? " · dans l'ordre" : ""}
                  </p>
                  <div className={g.etapes ? "relative" : ""}>
                    {g.etapes && (
                      <span
                        aria-hidden
                        className="absolute bottom-2.5 left-[13px] top-2.5 border-l border-border"
                      />
                    )}
                    {items.map((f) => {
                      const on = curFlags.includes(f);
                      const idx = g.flags.indexOf(f);
                      const passee = g.etapes && posee >= 0 && idx < posee;
                      return (
                        <button
                          key={f}
                          type="button"
                          role={g.etapes ? "radio" : "checkbox"}
                          aria-checked={on}
                          onClick={() => toggleFlag(f)}
                          className={`relative flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-muted ${
                            on ? "bg-muted/70" : ""
                          }`}
                        >
                          {g.etapes ? (
                            <span
                              aria-hidden
                              className={`relative z-[1] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border bg-background ${
                                on
                                  ? "border-foreground"
                                  : passee
                                    ? "border-muted-foreground/50"
                                    : "border-input"
                              }`}
                            >
                              {on && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
                              {passee && <Check className="h-2.5 w-2.5 text-muted-foreground" />}
                            </span>
                          ) : (
                            <span
                              aria-hidden
                              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                                on ? "border-foreground bg-foreground text-background" : "border-input"
                              }`}
                            >
                              {on && <Check className="h-2.5 w-2.5" />}
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 font-medium ${flagChipCls(f)} ${
                              passee ? "opacity-60" : ""
                            }`}
                          >
                            {g.etapes ? `${idx + 1} · ${f}` : f}
                          </span>
                          {on && g.etapes && (
                            <span className="ml-auto text-[10px] text-muted-foreground">en cours</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {suivante && (
                    <button
                      type="button"
                      onClick={() => toggleFlag(suivante)}
                      className="mt-0.5 flex w-full items-center gap-1 rounded px-1.5 py-0.5 text-left text-[11px] text-primary hover:bg-muted"
                    >
                      <ArrowDown className="h-3 w-3" /> Étape suivante : {suivante}
                    </button>
                  )}
                </div>
              );
            })}
            {autres.filter(match).length > 0 && (
              <div className="mt-1.5">
                <p className="px-1.5 pb-0.5 text-[11px] text-muted-foreground">Autres (posées)</p>
                {autres.filter(match).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleFlag(f)}
                    className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-muted"
                  >
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-sm border border-foreground bg-foreground text-background">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span className={`rounded px-1.5 py-0.5 font-medium ${flagChipCls(f)}`}>{f}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// Édition rapide en ligne d'une ligne de la liste des dossiers :
// rend les cellules « Statut » et « Flags » (deux <td>), auto-enregistrées.
export function DossierInlineEdit({
  id,
  statut,
  flags,
  statutOptions,
}: {
  id: number;
  statut: string;
  flags: string[];
  statutOptions: string[];
}) {
  return (
    <>
      <td className="px-3 py-3">
        <StatutSelect id={id} statut={statut} statutOptions={statutOptions} />
      </td>
      <td className="px-3 py-3">
        <FlagsEditor id={id} flags={flags} />
      </td>
    </>
  );
}
