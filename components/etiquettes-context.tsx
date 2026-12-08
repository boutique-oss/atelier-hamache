"use client";

// Liste des étiquettes (familles) partagée par le menu d'étiquettes, le
// formulaire dossier et l'ajout en série. Chargée en base par le layout ;
// mise à jour sur place après un ajout / une suppression.
import { createContext, useContext, useState } from "react";

import { FLAG_GROUPES, type FlagGroupe } from "@/lib/dossiers";

type Ctx = { groupes: FlagGroupe[]; setGroupes: (g: FlagGroupe[]) => void };
const EtiquettesCtx = createContext<Ctx>({ groupes: FLAG_GROUPES, setGroupes: () => {} });

export function EtiquettesProvider({
  initial,
  children,
}: {
  initial: FlagGroupe[];
  children: React.ReactNode;
}) {
  const [groupes, setGroupes] = useState(initial);
  return <EtiquettesCtx.Provider value={{ groupes, setGroupes }}>{children}</EtiquettesCtx.Provider>;
}

export const useEtiquettes = () => useContext(EtiquettesCtx);
