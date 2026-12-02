"use client";

import { useEffect, useRef } from "react";
import { rpc } from "@/lib/client/api";

export default function PrintBar({
  title,
  event,
  objet,
  footer,
  children,
}: {
  children?: React.ReactNode;
  title: string;
  event: "impression_fiche" | "impression_dossier";
  objet: string;
  footer: string;
}) {
  const safe = footer.replace(/["\\\n\r<>]/g, " ");
  const logged = useRef(false);
  useEffect(() => {
    document.title = title;
    const onPrint = () => {
      if (logged.current) return;
      logged.current = true;
      void rpc("auditLog", { event, objet }).catch(() => {});
    };
    window.addEventListener("beforeprint", onPrint);
    return () => window.removeEventListener("beforeprint", onPrint);
  }, [title, event, objet]);
  return (
    <>
      {/* Pied de page répété sur chaque page imprimée, comme dans les fiches Word */}
      <style>{`@page { @bottom-center { content: "${safe}"; font-family: Helvetica, Arial, sans-serif; font-size: 8pt; letter-spacing: 0.08em; } }`}</style>
    <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
      <span className="text-sm text-slate-700">{title}</span>
      <span className="text-xs text-slate-500">Imprimer, ou choisir « Enregistrer au format PDF » comme imprimante.</span>
      <button className="btn-primary ml-auto" onClick={() => window.print()}>
        Imprimer
      </button>
      {children}
    </div>
    </>
  );
}
