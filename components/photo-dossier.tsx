"use client";

// Photo de profil d'un dossier : rond cliquable (liste et fiche) qui ouvre la
// photo en grand, avec prise de vue, remplacement et choix de la version.
import { Camera, Download, ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { choisirAffichagePhoto, supprimerPhotoDossier } from "@/app/photos-dossier/actions";
import { urlPhoto, type AffichagePhoto, type PhotoDossier } from "@/lib/photo-dossier";

const LIBELLES: Record<AffichagePhoto, string> = {
  detouree: "Détourée",
  photo: "Photo entière",
  contour: "Contour",
};

// Réduit la photo sur le téléphone avant l'envoi (4 à 12 Mo → moins de 1 Mo).
// Le navigateur applique l'orientation et sait lire le HEIC des iPhone.
async function reduire(fichier: File): Promise<Blob> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.88));
    if (!blob) throw new Error();
    return blob;
  } catch {
    throw new Error("Ce fichier n'est pas une photo lisible.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoDossierRond({
  dossierId,
  nom,
  photo,
  taille = 40,
}: {
  dossierId: number;
  nom: string;
  photo: PhotoDossier | null;
  taille?: number;
}) {
  const [ouvert, setOuvert] = useState(false);
  const contour = photo?.affichage === "contour";
  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        aria-label={photo ? `Agrandir la photo de ${nom}` : `Ajouter une photo à ${nom}`}
        title={photo ? "Agrandir la photo" : "Ajouter une photo"}
        style={{ width: taille, height: taille }}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-slate-100 text-slate-400 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          photo ? "" : "border-dashed"
        }`}
      >
        {photo ? (
          // Image privée servie par notre API : next/image n'apporterait rien.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={urlPhoto(dossierId, photo, photo.affichage, true)}
            alt=""
            loading="lazy"
            className={`h-full w-full ${contour ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <Camera size={Math.round(taille * 0.42)} aria-hidden />
        )}
      </button>
      {ouvert && (
        <FenetrePhoto dossierId={dossierId} nom={nom} photo={photo} fermer={() => setOuvert(false)} />
      )}
    </>
  );
}

function FenetrePhoto({
  dossierId,
  nom,
  photo,
  fermer,
}: {
  dossierId: number;
  nom: string;
  photo: PhotoDossier | null;
  fermer: () => void;
}) {
  const router = useRouter();
  const dialogue = useRef<HTMLDialogElement>(null);
  const appareil = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const [vue, setVue] = useState<AffichagePhoto>(photo?.affichage ?? "detouree");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [attente, start] = useTransition();
  const occupe = envoi || attente;

  // <dialog> natif : passe au-dessus de la fiche en fenêtre et garde le focus.
  useEffect(() => {
    const d = dialogue.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Nouvelle photo reçue : on montre la version retenue.
  const version = photo?.version;
  useEffect(() => {
    if (photo) setVue(photo.affichage);
    setConfirmer(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  async function envoyer(fichier: File | undefined) {
    if (!fichier) return;
    setMessage("");
    setEnvoi(true);
    try {
      const corps = await reduire(fichier);
      const res = await fetch(`/api/dossiers/${dossierId}/photo`, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: corps,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Envoi impossible, réessayez.");
      if (!json.detouree) {
        setMessage("Aucun objet net trouvé : la photo entière est utilisée.");
      }
      start(() => router.refresh());
    } catch (e) {
      const reseau = e instanceof TypeError;
      setMessage(reseau ? "Pas de connexion, réessayez." : (e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  function agir(action: () => Promise<{ ok: true } | { ok: false; erreur: string }>) {
    setMessage("");
    start(async () => {
      const r = await action().catch(() => null);
      if (!r?.ok) setMessage(r?.erreur ?? "Action impossible, réessayez.");
      else router.refresh();
    });
  }

  const vues = photo
    ? ([photo.detouree && "detouree", "photo", photo.contour && "contour"].filter(
        Boolean
      ) as AffichagePhoto[])
    : [];
  const vueActive = vues.includes(vue) ? vue : "photo";
  const bouton =
    "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium disabled:opacity-50";

  return (
    <dialog
      ref={dialogue}
      aria-label={`Photo de ${nom}`}
      onClose={fermer}
      // Échap ferme la photo, pas la fiche ouverte derrière.
      onKeyDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) dialogue.current?.close();
      }}
      className="m-auto w-[min(94vw,40rem)] cursor-default overflow-y-auto rounded-xl border bg-background p-0 text-left text-foreground shadow-2xl backdrop:bg-black/60"
    >
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold">{nom}</h2>
          <button
            type="button"
            onClick={() => dialogue.current?.close()}
            aria-label="Fermer"
            className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative flex h-[min(55vh,30rem)] items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-500">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${photo.version}-${vueActive}`}
              src={urlPhoto(dossierId, photo, vueActive)}
              alt={`${nom} : ${LIBELLES[vueActive].toLowerCase()}`}
              className={`h-full w-full object-contain ${vueActive === "photo" ? "" : "p-3"}`}
            />
          ) : (
            <p className={`px-6 text-center text-sm ${envoi ? "invisible" : ""}`}>
              Cadrez le meuble en entier, si possible devant un fond dégagé.
            </p>
          )}
          {envoi && (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 text-sm font-medium text-slate-700"
            >
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              Détourage en cours…
            </div>
          )}
        </div>

        {vues.length > 1 && (
          <div className="mt-3 flex rounded-lg bg-muted p-1" role="group" aria-label="Version affichée">
            {vues.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === vueActive}
                onClick={() => setVue(v)}
                className={`min-h-10 flex-1 rounded-md px-2 text-sm ${
                  v === vueActive ? "bg-background font-medium shadow-sm" : "text-muted-foreground"
                }`}
              >
                {LIBELLES[v]}
              </button>
            ))}
          </div>
        )}

        {photo && (
          <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
            {photo.affichage === vueActive ? (
              <span className="text-muted-foreground">Version affichée dans le rond</span>
            ) : (
              <button
                type="button"
                disabled={occupe}
                onClick={() => agir(() => choisirAffichagePhoto(dossierId, vueActive))}
                className="min-h-11 font-medium text-primary hover:underline disabled:opacity-50"
              >
                Afficher cette version dans le rond
              </button>
            )}
            <a
              href={`${urlPhoto(dossierId, photo, vueActive)}&download=1`}
              className="inline-flex min-h-11 items-center gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Download size={15} /> Télécharger{vueActive === "contour" ? " le SVG" : ""}
            </a>
          </div>
        )}

        {message && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {message}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {/* L'appareil photo ne s'ouvre directement que sur écran tactile. */}
          <button
            type="button"
            disabled={occupe}
            onClick={() => appareil.current?.click()}
            className={`${bouton} hidden flex-1 bg-primary text-primary-foreground hover:bg-primary/90 [@media(pointer:coarse)]:inline-flex`}
          >
            <Camera size={18} /> {photo ? "Reprendre" : "Prendre une photo"}
          </button>
          <button
            type="button"
            disabled={occupe}
            onClick={() => galerie.current?.click()}
            className={`${bouton} flex-1 border hover:bg-accent`}
          >
            <ImagePlus size={18} />
            <span className="[@media(pointer:coarse)]:hidden">Choisir une image</span>
            <span className="hidden [@media(pointer:coarse)]:inline">Galerie</span>
          </button>
          {photo && (
            <button
              type="button"
              disabled={occupe}
              onClick={() =>
                confirmer ? agir(() => supprimerPhotoDossier(dossierId)) : setConfirmer(true)
              }
              aria-label={confirmer ? "Confirmer la suppression de la photo" : "Supprimer la photo"}
              className={`${bouton} border text-destructive hover:bg-destructive/10`}
            >
              <Trash2 size={17} /> {confirmer ? "Confirmer" : ""}
            </button>
          )}
        </div>
        {[appareil, galerie].map((ref, i) => (
          <input
            key={i}
            ref={ref}
            type="file"
            accept="image/*"
            {...(i === 0 ? { capture: "environment" as const } : {})}
            className="hidden"
            onChange={(e) => {
              void envoyer(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        ))}
      </div>
    </dialog>
  );
}
