import { and, eq, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { commandes, dossiers } from "@/db/schema";
import { AutoRefresh } from "@/components/auto-refresh";
import { PrintButton } from "@/components/print-button";

// Bons séparés (?type=commander | ?type=reception) du document
// /documents/bon-commande : un pour le bureau (à commander), un pour l'atelier
// (à réceptionner). Le rendu sans paramètre reste dans page.tsx, inchangé.

const ORANGE = "#F26A21";
const MARINE = "#16324F";
const INK = "#22303C";
const GRAY = "#6F6F6F";
const RULE = "rgba(22,50,79,0.22)";
const SANS = "'Rethink Sans', system-ui, sans-serif";
const SERIF = "'Fraunces', Georgia, serif";

const A_PRECISER = "À PRÉCISER";

export type TypeBon = "commander" | "reception";

// Normalise un nom de fournisseur pour regrouper « Houlès » / « HOULÈS » :
// espaces rognés et multiples réduits, majuscules (accents conservés).
function cleFournisseur(f: string | null): string {
  const k = (f ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("fr-FR");
  if (!k || k === "A PRECISER" || k === A_PRECISER) return A_PRECISER;
  return k;
}

// date_cde : texte, en principe AAAA-MM-JJ (champ date). → JJ/MM.
function jjmm(d: string | null): string {
  if (!d) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (iso) return `${iso[3]}/${iso[2]}`;
  const fr = /^(\d{1,2})\/(\d{1,2})/.exec(d);
  if (fr) return `${fr[1].padStart(2, "0")}/${fr[2].padStart(2, "0")}`;
  return d;
}

function qteTexte(qte: number | null, unite: string | null) {
  if (qte == null) return <span style={{ color: ORANGE, fontWeight: 700 }}>à calculer</span>;
  const n = Number.isInteger(qte) ? String(qte) : String(qte).replace(".", ",");
  return `${n} ${unite ?? ""}`.trim();
}

const th: React.CSSProperties = {
  fontFamily: SANS, fontSize: 9, fontWeight: 700, textTransform: "uppercase",
  letterSpacing: "0.08em", color: MARINE, textAlign: "left",
  padding: "5px 6px", borderBottom: `1.5px solid ${MARINE}`, background: "#F3F4F6",
};
const td: React.CSSProperties = {
  fontFamily: SANS, fontSize: 11, color: INK,
  padding: "7px 6px", borderBottom: `1px solid ${RULE}`, verticalAlign: "middle",
};
const caseACocher = (
  <span style={{ display: "inline-block", width: 14, height: 14, border: `1.5px solid ${MARINE}` }} />
);

type Col = { label: string; width: string; align?: "left" | "right" | "center" };

const COLS: Record<TypeBon, Col[]> = {
  commander: [
    { label: "Désignation", width: "24%" },
    { label: "Réf.", width: "12%" },
    { label: "Coloris", width: "11%" },
    { label: "Qté", width: "8%", align: "right" },
    { label: "Client", width: "13%" },
    { label: "Dossier", width: "10%" },
    { label: "Commandé", width: "7%", align: "center" },
    { label: "Date / N° cde", width: "15%" },
  ],
  reception: [
    { label: "Désignation", width: "21%" },
    { label: "Réf.", width: "10%" },
    { label: "Coloris", width: "9%" },
    { label: "Qté cdée", width: "7%", align: "right" },
    { label: "Client", width: "12%" },
    { label: "Cdé le", width: "6%", align: "center" },
    { label: "Qté reçue", width: "9%" },
    { label: "Reçu", width: "5%", align: "center" },
    { label: "Rangé où / remarque", width: "21%" },
  ],
};

const TITRES: Record<TypeBon, string> = {
  commander: "Bon à commander — Bureau",
  reception: "Bon de réception — Atelier",
};

const INTROS: Record<TypeBon, string> = {
  commander:
    "Liste des articles à commander auprès des fournisseurs. Une fois la commande passée : cocher « Commandé », noter la date et le n° de commande, puis cocher « commandé » dans l'ERP.",
  reception:
    "Feuille de réception à l'atelier. À l'arrivée d'un colis : vérifier le nombre de colis et l'état de l'emballage (réserves sur le bon du transporteur si besoin), mesurer le métrage reçu, cocher « Reçu », noter où c'est rangé, et donner la feuille au bureau pour mise à jour de l'ERP.",
};

export async function BonSepare({ type }: { type: TypeBon }) {
  const filtre =
    type === "commander"
      ? or(eq(commandes.estCommande, false), isNull(commandes.estCommande))
      : and(eq(commandes.estCommande, true), or(eq(commandes.estRecu, false), isNull(commandes.estRecu)));

  const rows = await db
    .select({
      id: commandes.id,
      fournisseur: commandes.fournisseur,
      client: commandes.client,
      designation: commandes.designation,
      reference: commandes.reference,
      coloris: commandes.coloris,
      qte: commandes.qte,
      unite: commandes.unite,
      dateCde: commandes.dateCde,
      dossierId: commandes.dossierId,
      nomDossier: dossiers.nomDossier,
    })
    .from(commandes)
    .leftJoin(dossiers, eq(commandes.dossierId, dossiers.id))
    .where(filtre);

  // Groupes par fournisseur normalisé ; « À PRÉCISER » toujours en dernier.
  const groupes = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = cleFournisseur(r.fournisseur);
    const arr = groupes.get(k) ?? [];
    arr.push(r);
    groupes.set(k, arr);
  }
  const coll = new Intl.Collator("fr", { sensitivity: "base" });
  const liste = [...groupes.entries()]
    .sort(([a], [b]) =>
      a === A_PRECISER ? 1 : b === A_PRECISER ? -1 : coll.compare(a, b)
    )
    .map(([f, items]) => [
      f,
      items.sort(
        (a, b) =>
          coll.compare(a.client ?? "", b.client ?? "") ||
          coll.compare(a.designation ?? "", b.designation ?? "")
      ),
    ] as const);

  const dateStr = new Date().toLocaleDateString("fr-FR");
  const cols = COLS[type];

  return (
    <>
      <title>{TITRES[type]}</title>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Rethink+Sans:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: ${SANS}; background: #EDEFF2; color: ${INK}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .print-btn {
          position: fixed; top: 14px; right: 14px; z-index: 999;
          background: ${ORANGE}; color: #fff; border: none; padding: 9px 20px;
          font-family: ${SANS}; font-size: 11px; font-weight: 700;
          text-transform: uppercase; letter-spacing: 0.1em; cursor: pointer; border-radius: 6px;
        }
        .sheet { width: 297mm; max-width: 100%; margin: 24px auto; background: #fff; box-shadow: 0 8px 40px rgba(22,50,79,0.10); padding: 10mm 12mm; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        td { word-wrap: break-word; }
        thead { display: table-header-group; }
        @page { size: A4 landscape; margin: 10mm 12mm; }
        @media print {
          body { background: #fff; }
          .sheet { box-shadow: none !important; margin: 0 !important; width: auto !important; padding: 0 !important; }
          .print-btn { display: none !important; }
          *, *::before, *::after { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          tr, .groupe, .pied { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      <PrintButton className="print-btn" />
      <AutoRefresh />

      <div className="sheet">
        {/* En-tête */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 24 }}>
          <div>
            <div style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 600, color: INK, lineHeight: 1.1 }}>
              Atelier Stéphan Hamache
            </div>
            <div style={{ fontFamily: SANS, fontSize: 10.5, color: GRAY, marginTop: 3 }}>
              Tapisserie d&apos;ameublement · Poitiers
            </div>
          </div>
          <div style={{ fontFamily: SANS, fontSize: 10.5, color: GRAY, textAlign: "right" }}>
            Édité le {dateStr}
          </div>
        </div>
        <div
          style={{
            marginTop: 10, background: ORANGE, color: "#fff", padding: "7px 12px",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            fontFamily: SANS,
          }}
        >
          <span style={{ fontWeight: 800, fontSize: 14, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {TITRES[type]}
          </span>
          <span style={{ fontWeight: 600, fontSize: 11 }}>
            {dateStr} · {rows.length} article{rows.length > 1 ? "s" : ""}
          </span>
        </div>
        <p style={{ fontFamily: SANS, fontSize: 10.5, color: INK, lineHeight: 1.45, marginTop: 8 }}>
          {INTROS[type]}
        </p>

        {rows.length === 0 ? (
          <p style={{ fontFamily: SANS, fontSize: 12, color: GRAY, marginTop: 24 }}>
            {type === "commander" ? "Aucun article à commander." : "Aucun article en attente de réception."}
          </p>
        ) : (
          liste.map(([fournisseur, items]) => (
            <div key={fournisseur} className="groupe" style={{ marginTop: 16 }}>
              <div
                style={{
                  fontFamily: SANS, fontWeight: 800, fontSize: 11.5, letterSpacing: "0.08em",
                  textTransform: "uppercase", color: fournisseur === A_PRECISER ? ORANGE : MARINE,
                  marginBottom: 4,
                }}
              >
                {fournisseur}{" "}
                <span style={{ fontWeight: 500, color: GRAY }}>
                  · {items.length} article{items.length > 1 ? "s" : ""}
                </span>
              </div>
              <table>
                <colgroup>
                  {cols.map((c) => <col key={c.label} style={{ width: c.width }} />)}
                </colgroup>
                <thead>
                  <tr>
                    {cols.map((c) => (
                      <th key={c.label} style={{ ...th, textAlign: c.align ?? "left" }}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) =>
                    type === "commander" ? (
                      <tr key={c.id}>
                        <td style={{ ...td, fontWeight: 600 }}>{c.designation || "—"}</td>
                        <td style={td}>{c.reference}</td>
                        <td style={td}>{c.coloris}</td>
                        <td style={{ ...td, textAlign: "right" }}>{qteTexte(c.qte, c.unite)}</td>
                        <td style={td}>{c.client}</td>
                        <td style={{ ...td, color: GRAY }}>{c.nomDossier ?? ""}</td>
                        <td style={{ ...td, textAlign: "center" }}>{caseACocher}</td>
                        <td style={td} />
                      </tr>
                    ) : (
                      <tr key={c.id}>
                        <td style={{ ...td, fontWeight: 600 }}>{c.designation || "—"}</td>
                        <td style={td}>{c.reference}</td>
                        <td style={td}>{c.coloris}</td>
                        <td style={{ ...td, textAlign: "right" }}>{qteTexte(c.qte, c.unite)}</td>
                        <td style={td}>{c.client}</td>
                        <td style={{ ...td, textAlign: "center", color: GRAY }}>{jjmm(c.dateCde)}</td>
                        <td style={td} />
                        <td style={{ ...td, textAlign: "center" }}>{caseACocher}</td>
                        <td style={td} />
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          ))
        )}

        {/* Pied */}
        <div className="pied" style={{ marginTop: 22, fontFamily: SANS, fontSize: 10.5, color: INK, lineHeight: 1.6 }}>
          {type === "commander" ? (
            <>
              <div>
                <strong>Fournisseur À PRÉCISER</strong> : choisir le fournisseur avant de commander.
              </div>
              <div>
                <strong style={{ color: ORANGE }}>Quantités « à calculer »</strong> : à reprendre sur le relevé du dossier.
              </div>
            </>
          ) : (
            <div style={{ display: "flex", gap: 36, fontWeight: 700, letterSpacing: "0.04em", marginTop: 6 }}>
              <span>RÉCEPTIONNÉ PAR : ____________________</span>
              <span>DATE : ______________</span>
              <span>VISA BUREAU (ERP à jour) : ____________________</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
