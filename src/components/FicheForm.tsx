"use client";

import type { Field } from "@/lib/fiches";
import type { FicheData } from "@/lib/types";

function OuiNon({ value, onChange }: { value: unknown; onChange: (v: string | null) => void }) {
  return (
    <div className="flex gap-2">
      {["oui", "non"].map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(value === v ? null : v)}
          className={`min-w-20 rounded-lg px-4 py-2 text-sm font-medium ring-1 ${value === v ? "bg-indigo-700 text-white ring-indigo-700" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"}`}
        >
          {v === "oui" ? "Oui" : "Non"}
        </button>
      ))}
    </div>
  );
}

function FieldInput({ f, data, set }: { f: Field; data: FicheData; set: (id: string, v: unknown) => void }) {
  const v = data[f.id];
  switch (f.kind) {
    case "textarea":
      return (
        <textarea
          className="input"
          rows={Math.max(3, Math.min(10, f.lines ?? 4))}
          value={(v as string) ?? ""}
          onChange={(e) => set(f.id, e.target.value)}
        />
      );
    case "text":
      return <input className="input" value={(v as string) ?? ""} onChange={(e) => set(f.id, e.target.value)} />;
    case "number":
      return (
        <input
          className="input !w-32"
          type="number"
          min={0}
          inputMode="numeric"
          value={(v as string) ?? ""}
          onChange={(e) => set(f.id, e.target.value)}
        />
      );
    case "date":
      return <input className="input !w-48" type="date" value={(v as string) ?? ""} onChange={(e) => set(f.id, e.target.value)} />;
    case "ouinon":
      return (
        <div className="grid gap-2">
          <OuiNon value={v} onChange={(x) => set(f.id, x)} />
          {f.ifOui && v === "oui" && (
            <div>
              <label className="label">{f.ifOui.label}</label>
              <FieldInput f={f.ifOui} data={data} set={set} />
            </div>
          )}
        </div>
      );
    case "echelle": {
      const detailed = f.options.some((o) => o.detail);
      return (
        <div className={`grid gap-2 ${detailed ? "sm:grid-cols-5" : ""}`} style={detailed ? undefined : { gridTemplateColumns: `repeat(${f.options.length}, minmax(0, 1fr))` }}>
          {f.options.map((o) => {
            const on = v === o.value;
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => set(f.id, on ? null : o.value)}
                className={`rounded-lg px-2 py-2 text-center text-sm ring-1 transition ${on ? "bg-indigo-700 text-white ring-indigo-700" : "bg-white text-slate-800 ring-slate-300 hover:bg-indigo-50"}`}
              >
                <div className="text-base font-semibold">{o.label}</div>
                {o.detail && <div className={`mt-1 text-xs leading-snug ${on ? "text-indigo-100" : "text-slate-500"}`}>{o.detail}</div>}
              </button>
            );
          })}
        </div>
      );
    }
    case "cases": {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      return (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            {f.options.map((o) => {
              const on = arr.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => set(f.id, on ? arr.filter((x) => x !== o.value) : [...arr, o.value])}
                  className={`rounded-lg px-3 py-2 text-sm ring-1 ${on ? "bg-indigo-700 text-white ring-indigo-700" : "bg-white ring-slate-300 hover:bg-slate-50"}`}
                >
                  {on ? "☑ " : "☐ "}
                  {o.label}
                </button>
              );
            })}
          </div>
          {f.autre && (
            <input className="input" placeholder="Autre :" value={(data[f.autre] as string) ?? ""} onChange={(e) => set(f.autre!, e.target.value)} />
          )}
        </div>
      );
    }
  }
}

export default function FicheForm({ fields, data, onChange }: { fields: Field[]; data: FicheData; onChange: (d: FicheData) => void }) {
  const set = (id: string, v: unknown) => onChange({ ...data, [id]: v });
  return (
    <div className="grid gap-5">
      {fields.map((f) => (
        <div key={f.id}>
          <label className="label !text-[15px] !text-slate-800">{f.label}</label>
          <FieldInput f={f} data={data} set={set} />
        </div>
      ))}
    </div>
  );
}
