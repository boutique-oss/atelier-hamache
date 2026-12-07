"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Recharge les données serveur d'une page restée ouverte : toutes les
// `intervalMs` (onglet visible seulement) et dès qu'on revient sur l'onglet.
// Les documents imprimables (bons à commander / de réception) reflètent ainsi
// une commande créée ailleurs sans avoir à recharger la page.
export function AutoRefresh({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const rafraichir = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = window.setInterval(rafraichir, intervalMs);
    document.addEventListener("visibilitychange", rafraichir);
    window.addEventListener("focus", rafraichir);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", rafraichir);
      window.removeEventListener("focus", rafraichir);
    };
  }, [router, intervalMs]);
  return null;
}
