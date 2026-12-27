import { useEffect, useMemo, useState } from "react";
import type { Plantilla } from "@gestion/documentos";
import { CalendarDays, ListFilter, User } from "lucide-react";

import { A4PreviewDialog } from "./a4-preview-dialog";
import { CashRegisterIcon } from "./cash-register-icon";
import { Espera } from "./espera";
import { getCajaParaImprimir, type SesionParaImprimir } from "./lib/api";
import {
  cajaParaImprimirHtml,
  TIPOS_DE_MOVIMIENTO,
  usuariosDeCaja,
  type FiltroDeCaja,
  type TipoDeMovimiento,
} from "./lib/caja-para-imprimir";
import { getDocumentTemplate } from "./lib/document-template-api";
import { useEmpresas } from "./lib/empresas";
import {
  argentineToday,
  atajoDeFechas,
  datePresets,
  presetRange,
  type DatePreset,
} from "./lib/report-view";
import { Interruptor } from "./preventa-ui";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";

const etiqueta = "mb-1 text-xs font-semibold text-slate-600";

/**
 * «Imprimir» de Caja (SISTEMA-211, pedido del usuario): los movimientos con la
 * hoja de los comprobantes, filtrando por fecha, caja, usuario y tipo. Los
 * filtros y la hoja van en la misma ventana: lo que se ve es lo que sale.
 */
export function ImprimirCajaDialog({
  token,
  organizationId,
  branchId,
  branchName,
  cajas,
  inicial,
  onClose,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  cajas: readonly { id: string; name: string }[];
  /** Lo que se estaba mirando en Caja. */
  inicial: Pick<FiltroDeCaja, "desde" | "hasta" | "cajaId">;
  onClose: () => void;
}) {
  const hoy = argentineToday();
  const [filtro, setFiltro] = useState<FiltroDeCaja>({
    ...inicial,
    usuario: "",
    tipo: "",
    vista: "movimientos",
    totalPorCaja: true,
  });
  const cambiar = (cambio: Partial<FiltroDeCaja>) =>
    setFiltro((antes) => ({ ...antes, ...cambio }));
  const [plantilla, setPlantilla] = useState<Plantilla>();
  // Con las fechas de lo traído: al cambiarlas, la hoja anterior queda a la
  // vista hasta que llega la nueva, sin mezclar un período con otro.
  const [traido, setTraido] = useState<{
    desde: string;
    hasta: string;
    sesiones: SesionParaImprimir[];
  }>();
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const { empresas, actualId } = useEmpresas();
  const empresa =
    empresas.find((e) => e.id === actualId)?.nombre ??
    empresas[0]?.nombre ??
    branchName;
  const { desde, hasta } = filtro;
  useEffect(() => {
    let vigente = true;
    void getDocumentTemplate(token, organizationId, branchId)
      .then((p) => ({
        accentColor: p.accentColor,
        logo: p.logo,
        footerText: p.footerText,
      }))
      .catch(() => ({}))
      .then((p) => vigente && setPlantilla(p));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId]);
  useEffect(() => {
    const corte = new AbortController();
    setFallo(false);
    void getCajaParaImprimir(
      token,
      organizationId,
      branchId,
      desde,
      hasta,
      corte.signal,
    )
      .then((sesiones) => {
        if (!corte.signal.aborted) setTraido({ desde, hasta, sesiones });
      })
      .catch(() => {
        if (!corte.signal.aborted) setFallo(true);
      });
    return () => corte.abort();
  }, [token, organizationId, branchId, desde, hasta, intento]);
  const cajaElegida = cajas.find((c) => c.id === filtro.cajaId)?.name;
  const html = useMemo(
    () =>
      traido && plantilla
        ? cajaParaImprimirHtml(
            traido.sesiones,
            { ...filtro, desde: traido.desde, hasta: traido.hasta },
            {
              empresa,
              sucursal: branchName,
              caja: cajaElegida,
              ahora: new Date(),
            },
            plantilla,
          )
        : undefined,
    [traido, plantilla, filtro, empresa, branchName, cajaElegida],
  );
  const usuarios = useMemo(
    () => usuariosDeCaja(traido?.sesiones ?? []),
    [traido],
  );
  const alDia = traido?.desde === desde && traido.hasta === hasta;
  const cierres = filtro.vista === "cierres";
  return (
    <A4PreviewDialog
      title="Imprimir caja"
      html={html}
      listo={alDia && !fallo}
      onClose={onClose}
      espera={
        fallo ? (
          <SinRespuesta onReintentar={() => setIntento((n) => n + 1)} />
        ) : !html ? (
          <Espera>Buscando los movimientos…</Espera>
        ) : null
      }
      filtros={
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 min-[76rem]:grid-cols-1">
          <div
            role="group"
            aria-label="Qué imprimir"
            className="grid grid-cols-2 gap-1 self-end rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            {(
              [
                ["movimientos", "Movimientos"],
                ["cierres", "Cierres"],
              ] as const
            ).map(([vista, texto]) => (
              <button
                key={vista}
                type="button"
                aria-pressed={filtro.vista === vista}
                onClick={() => cambiar({ vista })}
                className={`h-8 rounded-lg text-sm! font-medium transition ${
                  filtro.vista === vista
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
          <div>
            <p className={etiqueta}>Período</p>
            <ProductFilterSelect
              compact
              label="Período"
              icon={<CalendarDays size={15} aria-hidden />}
              value={atajoDeFechas(desde, hasta, hoy)}
              options={datePresets.map(({ id, label }) => ({
                value: id,
                label,
              }))}
              onChange={(id) => {
                if (id === "custom") return;
                const rango = presetRange(
                  id as Exclude<DatePreset, "custom">,
                  hoy,
                );
                cambiar({ desde: rango.from, hasta: rango.to });
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <p className={etiqueta}>Desde</p>
              <SelectorFecha
                compact
                label="Desde"
                value={desde}
                max={hasta}
                permitirVacio={false}
                onChange={(valor) => valor && cambiar({ desde: valor })}
              />
            </div>
            <div className="min-w-0">
              <p className={etiqueta}>Hasta</p>
              <SelectorFecha
                compact
                label="Hasta"
                value={hasta}
                min={desde}
                max={hoy}
                permitirVacio={false}
                onChange={(valor) => valor && cambiar({ hasta: valor })}
              />
            </div>
          </div>
          <div>
            <p className={etiqueta}>Caja</p>
            <ProductFilterSelect
              compact
              label="Caja"
              icon={<CashRegisterIcon size={15} />}
              value={filtro.cajaId}
              options={[
                { value: "", label: "Todas las cajas" },
                ...cajas.map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(cajaId) => cambiar({ cajaId })}
            />
          </div>
          {/* Un cierre es de toda la caja: no se parte por usuario ni por tipo. */}
          <div className={cierres ? "opacity-50" : ""}>
            <p className={etiqueta}>Usuario</p>
            <ProductFilterSelect
              compact
              label="Usuario"
              disabled={cierres}
              icon={<User size={15} aria-hidden />}
              value={filtro.usuario}
              options={[
                { value: "", label: "Todos" },
                ...[
                  ...new Set([
                    ...usuarios,
                    ...(filtro.usuario ? [filtro.usuario] : []),
                  ]),
                ].map((nombre) => ({ value: nombre, label: nombre })),
              ]}
              onChange={(usuario) => cambiar({ usuario })}
            />
          </div>
          <div className={cierres ? "opacity-50" : ""}>
            <p className={etiqueta}>Tipo de movimiento</p>
            <ProductFilterSelect
              compact
              label="Tipo de movimiento"
              disabled={cierres}
              icon={<ListFilter size={15} aria-hidden />}
              value={filtro.tipo}
              options={TIPOS_DE_MOVIMIENTO.map(({ id, label }) => ({
                value: id,
                label,
              }))}
              onChange={(tipo) => cambiar({ tipo: tipo as TipoDeMovimiento })}
            />
          </div>
          <div className={cierres ? "opacity-50" : ""}>
            <Interruptor
              label="Total por caja"
              checked={filtro.totalPorCaja}
              disabled={cierres}
              onChange={(totalPorCaja) => cambiar({ totalPorCaja })}
            />
          </div>
        </div>
      }
    />
  );
}
