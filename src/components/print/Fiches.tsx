"use client";

import { ALERTE, ALLIANCE, EVOLUTION, EVOLUTION_BILAN, FICHE_TITRES, INQUIETUDE, INQUIETUDE_BILAN, STRESS10, STRESS5, type Option } from "@/lib/fiches";
import { nomComplet, type Entretien, type Participant } from "@/lib/client/store";
import type { EntretienType, FicheData, UserPublic } from "@/lib/types";

// ---------- Briques de mise en page ----------

export function Header({ type }: { type: EntretienType }) {
  const [t1, t2] = FICHE_TITRES[type];
  return (
    <div className="ph-header">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ph-logo" src="/logo-academie.png" alt="Académie de Strasbourg" />
      <div className="ph-box">
        <div>PROTOCOLE « BIEN-ETRE AU COLLEGE »</div>
        <div>{t1}</div>
        {t2 && <div>{t2}</div>}
        <div>
          <span className="ph-conf">CONFIDENTIEL</span>
        </div>
      </div>
    </div>
  );
}

export function Footer({ text }: { text: string }) {
  return <div className="ph-footer-screen">{text}</div>;
}

function Fill({ v, short }: { v?: unknown; short?: boolean }) {
  const s = v === null || v === undefined ? "" : String(v);
  return <span className={`ph-fill${short ? " w-short" : ""}`}>{s}</span>;
}

function Line({ label, v, children }: { label: string; v?: unknown; children?: React.ReactNode }) {
  return (
    <div className="ph-line">
      <span className="lbl">{label}</span>
      {children ?? <Fill v={v} />}
    </div>
  );
}

function Ruled({ label, v, lines }: { label?: string; v?: unknown; lines: number }) {
  const s = typeof v === "string" ? v : "";
  return (
    <div className="ph-avoid">
      {label && <p>{label}</p>}
      <div className="ph-ruled" style={{ minHeight: `${lines * 16}pt` }}>
        {s}
      </div>
    </div>
  );
}

const Box = ({ on }: { on: boolean }) => <span className="ph-box-check">{on ? "☒" : "☐"}</span>;

function OuiNon({ v }: { v: unknown }) {
  return (
    <>
      <span style={{ marginLeft: "10mm" }}>
        <Box on={v === "oui"} /> Oui
      </span>
      <span style={{ marginLeft: "12mm" }}>
        <Box on={v === "non"} /> Non
      </span>
    </>
  );
}

function Scale({ label, options, v }: { label: string; options: Option[]; v: unknown }) {
  const detailed = options.some((o) => o.detail);
  return (
    <div className="ph-avoid">
      <p>{label}</p>
      <table className="ph-scale">
        <tbody>
          <tr>
            {options.map((o) => (
              <td key={o.value} className={`${v === o.value ? "on" : ""}${detailed ? "" : " num-only"}`}>
                <span className="n">{o.label}</span>
                {o.detail && <div>{o.detail}</div>}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function dateLongue(iso: string | null | undefined, heure?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return heure ? `${s} à ${heure.replace(":", "h")}` : s;
}
const dateCourte = (iso: unknown) => {
  if (typeof iso !== "string" || !iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};
const nomU = (users: UserPublic[], id: string | null | undefined) => users.find((u) => u.id === id)?.nom ?? "";

// ---------- Fiches ----------

type Common = { users: UserPublic[]; footer: string };

export function FicheCible({ p, e, users, footer }: Common & { p?: Participant; e?: Entretien }) {
  const f: FicheData = e?.f ?? {};
  const alerte = Array.isArray(f.alerte) ? (f.alerte as string[]) : [];
  return (
    <section className="sheet">
      <Header type="cible" />
      <Line label="Nom de l’élève :" v={p ? `${nomComplet(p)}${p.d.classe ? ` (${p.d.classe})` : ""}` : ""} />
      <div className="ph-line">
        <span className="lbl">Date de l’entretien :</span>
        <Fill v={dateCourte(e?.date)} />
        <span className="lbl" style={{ marginLeft: "8mm" }}>Référent cible :</span>
        <Fill v={nomU(users, e?.intervenant_id)} />
      </div>
      <Ruled label="Les faits relatés par l’élève, ses inquiétudes, ses demandes :" v={f.faits} lines={9} />
      <p style={{ fontSize: "10pt" }}>Comment la situation a-t-elle été portée à la connaissance de l’établissement ? Qui a alerté l’équipe ?</p>
      <p style={{ fontSize: "10pt", display: "flex", justifyContent: "space-around" }}>
        {ALERTE.map((o) => (
          <span key={o.value}>
            <Box on={alerte.includes(o.value)} /> {o.label}
          </span>
        ))}
      </p>
      <Line label="Autre :" v={f.alerte_autre} />
      <Ruled label="Combien d’intimidateurs présumés a-t-il mentionné et lesquels ?" v={f.intimidateurs} lines={2} />
      <p>
        La famille a-t-elle été contactée ? <OuiNon v={f.famille_contactee} />
      </p>
      <p>
        Un entretien avec la famille a-t-il été mené ou prévu ?
        <span style={{ marginLeft: "6mm" }}>
          <Box on={f.entretien_famille === "oui"} /> Oui, date : <span className="ph-fill" style={{ display: "inline-block", minWidth: "30mm" }}>{f.entretien_famille === "oui" ? dateCourte(f.entretien_famille_date) : ""}</span>
        </span>
        <span style={{ marginLeft: "6mm" }}>
          <Box on={f.entretien_famille === "non"} /> Non
        </span>
      </p>
      <Line label="Durée de l’entretien (en minutes) :" v={f.duree} />
      <Line label="Date du prochain entretien :" v={dateCourte(f.prochain)} />
      <Scale label="Évaluation du degré d’inquiétude du référent concernant l’élève :" options={INQUIETUDE} v={f.inquietude} />
      <Scale label="Qualité de l’alliance à la fin de l’entretien :" options={ALLIANCE} v={f.alliance} />
      <Ruled label="Mesures prises par la cellule « Bien-être au collège » :" v={f.mesures} lines={3} />
      <Footer text={footer} />
    </section>
  );
}

export function FicheParents({ p, e, users, footer }: Common & { p?: Participant; e?: Entretien }) {
  const f: FicheData = e?.f ?? {};
  return (
    <section className="sheet">
      <Header type="parents" />
      <Line label="Nom de l’élève :" v={p ? `${nomComplet(p)}${p.d.classe ? ` (${p.d.classe})` : ""}` : ""} />
      <div className="ph-line">
        <span className="lbl">Date de l’entretien :</span>
        <Fill v={dateCourte(e?.date)} />
        <span className="lbl" style={{ marginLeft: "8mm" }}>Intervenant :</span>
        <Fill v={nomU(users, e?.intervenant_id)} />
      </div>
      <Ruled label="Les faits relatés par les parents, leurs inquiétudes, leurs demandes :" v={f.faits} lines={5} />
      <Line label="Durée de l’entretien (en minutes) :" v={f.duree} />
      <Line label="Date du prochain entretien :" v={dateCourte(f.prochain)} />
      <Scale
        label="Évaluation du degré d’inquiétude du référent concernant l’élève suite à l’entretien avec les parents :"
        options={INQUIETUDE}
        v={f.inquietude}
      />
      <Scale label="Qualité de l’alliance avec les parents à la fin de l'entretien :" options={ALLIANCE} v={f.alliance} />
      <Ruled label="Mesures prises par la cellule « Bien-être au collège » :" v={f.mesures} lines={4} />
      <Footer text={footer} />
    </section>
  );
}

const rangTitre = (r: number) => (r === 1 ? "1er" : `${r}ème`);

export function FicheIntimidateur({
  p,
  cible,
  entretiens,
  users,
  footer,
}: Common & { p?: Participant; cible?: Participant; entretiens: Entretien[] }) {
  const n = Math.max(3, entretiens.length);
  const slots = Array.from({ length: n }, (_, i) => entretiens.find((e) => e.rang === i + 1) ?? entretiens[i]);
  return (
    <section className="sheet">
      <Header type="intimidateur" />
      <div className="ph-line">
        <span className="lbl">NOM- PRENOM :</span>
        <Fill v={p ? nomComplet(p) : ""} />
        <span className="lbl" style={{ marginLeft: "8mm" }}>Classe :</span>
        <Fill v={p?.d.classe} short />
      </div>
      <Line label="Elève cible :" v={cible ? nomComplet(cible) : ""} />
      {slots.map((e, i) => {
        const f: FicheData = e?.f ?? {};
        const r = i + 1;
        return (
          <div key={i} className="ph-entretien" style={i === 1 ? { breakBefore: "page" } : undefined}>
            <div className="ph-line">
              <span className="lbl">
                <b>{rangTitre(r)} ENTRETIEN :</b> <b>Entretien mené par :</b>
              </span>
              <Fill v={nomU(users, e?.intervenant_id)} />
            </div>
            <Line label="Date :" v={dateLongue(e?.date, e?.heure)} />
            <Line label="Durée de l’entretien (en minutes) :" v={f.duree} />
            <Scale label="Évaluation de l’état de stress de l’élève en début d’entretien (1 = faible, 5 = fort) :" options={STRESS5} v={f.stress_debut} />
            {r === 1 ? (
              <>
                <p>
                  L’élève a-t-il reconnu que la cible n’allait pas bien ? <OuiNon v={f.reconnait} />
                </p>
                <Scale label="Évaluation du degré de préoccupation de l’élève pour la cible (1 = faible, 5 = forte) :" options={STRESS5} v={f.preoccupation} />
              </>
            ) : (
              <Scale
                label="Évaluation de l’attitude de l’élève vis-vis de l’élève cible (-2 = évolution très négative, -1 = évolution négative, 0 = aucun changement, 1 = amélioration, 2 = nette amélioration) :"
                options={EVOLUTION}
                v={f.attitude}
              />
            )}
            <p>
              L’élève a-t-il fait des suggestions pour améliorer la situation de la cible ? <OuiNon v={f.suggestions} />
            </p>
            <Ruled label="Si oui, quelles sont ces suggestions ?" v={f.suggestions === "oui" ? f.suggestions_texte : ""} lines={r === 1 ? 6 : 3} />
            <Ruled label="Autres informations :" v={f.autres} lines={r === 1 ? 6 : 2} />
            <Scale label="Évaluation de l’état de stress de l’élève à la fin de l’entretien (1 = faible, 5 = fort) :" options={STRESS5} v={f.stress_fin} />
          </div>
        );
      })}
      <Footer text={footer} />
    </section>
  );
}

export function FicheBilan({ p, entretiens, users, footer }: Common & { p?: Participant; entretiens: Entretien[] }) {
  const n = Math.max(3, entretiens.length);
  const slots = Array.from({ length: n }, (_, i) => entretiens.find((e) => e.rang === i + 1) ?? entretiens[i]);
  const ligneInfos = (e?: Entretien) => (
    <div className="ph-line">
      <span className="lbl">Date de l’entretien :</span>
      <Fill v={dateCourte(e?.date)} />
      <span className="lbl">Durée de l’entretien (en minutes) :</span>
      <Fill v={e?.f?.duree} short />
      <span className="lbl">Intervenant :</span>
      <Fill v={nomU(users, e?.intervenant_id)} />
    </div>
  );
  return (
    <section className="sheet">
      <Header type="bilan" />
      <p className="ph-h ph-center">Bilan de l’entretien avec l’élève (remplir une fiche par entretien)</p>
      <Line label="Nom de l’élève :" v={p ? `${nomComplet(p)}${p.d.classe ? ` (${p.d.classe})` : ""}` : ""} />
      {slots.map((e, i) => {
        const f: FicheData = e?.f ?? {};
        return i === 0 ? (
          <div key={i}>
            {ligneInfos(e)}
            <Ruled label="Les faits relatés par l’élève, ses inquiétudes, ses demandes :" v={f.faits} lines={7} />
            <Scale
              label="Evaluation par l’élève de son degré de stress lorsqu’il entre au collège (lui faire entourer lui-même le numéro sur l’échelle présentée) :"
              options={STRESS10}
              v={f.stress}
            />
            <Scale label="Évaluation du degré d’inquiétude de l’intervenant concernant l’élève :" options={INQUIETUDE_BILAN} v={f.inquietude} />
            <Scale label="Qualité de l’alliance à la fin de l’entretien :" options={ALLIANCE} v={f.alliance} />
            <Ruled label="Propositions, synthèse de l’entretien :" v={f.synthese} lines={4} />
          </div>
        ) : (
          <div key={i} className="ph-entretien ph-avoid">
            <p className="ph-h ph-center">{i + 1}ème entretien</p>
            {ligneInfos(e)}
            <Scale
              label="Évaluation de la situation selon l’élève : (-2 = évolution très négative, -1 = évolution négative, 0 = aucun changement, 1 = amélioration, 2 = nette amélioration) :"
              options={EVOLUTION_BILAN}
              v={f.evolution}
            />
            <Scale label="Évaluation du degré d’inquiétude de l’intervenant concernant l’élève :" options={INQUIETUDE_BILAN} v={f.inquietude} />
            <Ruled label="Propositions, synthèse de l’entretien :" v={f.synthese} lines={3} />
          </div>
        );
      })}
      <Footer text={footer} />
    </section>
  );
}
