import { useState } from "react";
import { CalendarPlus, X } from "lucide-react";

import type { DiaEspecial, ModoFeriado } from "./lib/catalogo-online-api";
import {
  conModo,
  diaEspecialNuevo,
  diasQueVienen,
  fechaDeFeriado,
  hoyEnArgentina,
  LARGO_NOMBRE_FERIADO,
} from "./lib/feriados-chat";
import { FranjasDelDia } from "./catalogo-chat-franjas";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";

const MODOS: { value: ModoFeriado; label: string }[] = [
  { value: "especial", label: "Horario especial" },
  { value: "cerrado", label: "No atiende" },
];

/**
 * Días especiales del horario del chat (DRO-39). No hay feriados cargados de
 * antemano: la droguería agrega el día que atiende con otro horario (o que no
 * atiende) y listo. El motivo es opcional.
 */
export function FeriadosDelChat({
  guardados,
  onCambiar,
}: {
  guardados: DiaEspecial[];
  onCambiar: (dias: DiaEspecial[]) => void;
}) {
  const hoy = hoyEnArgentina();
  const dias = diasQueVienen(guardados, hoy);
  const [aviso, setAviso] = useState("");

  const cambiar = (fecha: string, cambio: (d: DiaEspecial) => DiaEspecial) =>
    onCambiar(dias.map((d) => (d.date === fecha ? cambio(d) : d)));

  const agregar = (fecha: string) => {
    if (!fecha) return;
    if (dias.some((d) => d.date === fecha))
      return setAviso(`El ${fechaDeFeriado(fecha, hoy)} ya está en la lista.`);
    setAviso("");
    onCambiar(diasQueVienen([...dias, diaEspecialNuevo(fecha)], hoy));
  };

  return (
    <div className="flex flex-col gap-2">
      {dias.length ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {dias.map((dia) => {
            const fecha = fechaDeFeriado(dia.date, hoy);
            return (
              <li
                key={dia.date}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
              >
                <span className="w-28 shrink-0 text-sm font-medium tabular-nums text-slate-800">
                  {fecha}
                </span>
                <div className="w-44">
                  <ProductFilterSelect
                    compact
                    label={`Cómo atendés el ${fecha}`}
                    value={dia.mode}
                    icon={null}
                    options={MODOS}
                    onChange={(valor) =>
                      cambiar(dia.date, (d) => conModo(d, valor as ModoFeriado))
                    }
                  />
                </div>
                {dia.mode === "especial" ? (
                  <FranjasDelDia
                    nombre={fecha}
                    franjas={dia.hours}
                    onCambiar={(hours) =>
                      cambiar(dia.date, (d) => ({ ...d, hours }))
                    }
                  />
                ) : null}
                <input
                  value={dia.name}
                  maxLength={LARGO_NOMBRE_FERIADO}
                  aria-label={`Motivo del ${fecha} (opcional)`}
                  placeholder="Motivo (opcional)"
                  onChange={(event) => {
                    const name = event.target.value;
                    cambiar(dia.date, (d) => ({ ...d, name }));
                  }}
                  className="h-10 min-w-40 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/10"
                />
                <button
                  type="button"
                  aria-label={`Quitar el ${fecha}`}
                  onClick={() =>
                    onCambiar(dias.filter((d) => d.date !== dia.date))
                  }
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <X size={15} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="w-56">
        <SelectorFecha
          compact
          label="Agregar un día especial"
          vacio="Agregar un día"
          icon={<CalendarPlus size={15} aria-hidden />}
          min={hoy}
          permitirVacio={false}
          value=""
          onChange={agregar}
        />
      </div>
      {aviso ? (
        <p role="alert" className="text-xs text-amber-700">
          {aviso}
        </p>
      ) : null}
    </div>
  );
}
