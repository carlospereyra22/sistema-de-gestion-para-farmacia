import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  CopyPlus,
  Factory,
  HandCoins,
  MessageCircle,
  PackageCheck,
  Pencil,
  Printer,
  ShoppingCart,
  Undo2,
  X,
} from "lucide-react";
import type {
  CobroParaVentas,
  EstadoDeTrabajo,
  FichaDeTrabajo,
  ParteDeCobro,
} from "@gestion/contracts";

import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { fechaCorta, fechaYHora, hoyArgentina, pesos } from "./lib/finanzas";
import {
  aCargoDelCliente,
  cuandoSeEntrega,
  nombreDeEstado,
  nombreDeTipoDeTrabajo,
  nombreDeUso,
  PASO_ATRAS,
  PASOS,
  TONO_DE_ESTADO,
} from "./lib/optica";
import {
  anularTrabajo,
  getCobro,
  getTrabajo,
  marcarAviso,
  pasarTrabajo,
} from "./lib/optica-api";
import { TONOS_DE_TRABAJO } from "./lib/optica-estilo";
import {
  comoSeCobro,
  hojaDeOrden,
  hojaDeReceta,
  hojaDeRetiro,
  ordenEnTexto,
  TITULO_DE_HOJA,
  type HojaDeOptica,
} from "./lib/optica-imprimir";
import { useRecordado } from "./lib/recordado";
import { useUnaVez } from "./lib/una-vez";
import { useReintento } from "./lib/use-reintento";
import { AvisarDueno } from "./mascota-dialogos";
import { AnularConMotivo, TablaDeGraduacion } from "./optica-receta";
import { EditorDeTrabajo } from "./optica-trabajo-editor";
import { SinRespuesta } from "./sin-respuesta";
import { PayableDialog } from "./supplier-payables/dialog";

const ICONO_DEL_PASO: Partial<Record<EstadoDeTrabajo, ReactNode>> = {
  EN_LABORATORIO: <Factory size={15} />,
  LISTO: <PackageCheck size={15} />,
  ENTREGADO: <Check size={15} />,
};

type Abierto =
  | { que: "editar" | "repetir" | "anular" | "avisar" | "entregar" }
  | { que: "imprimir"; hoja: HojaDeOptica };

/** Un trabajo: cómo va, qué lleva, qué se cobró y lo que hay que hacer. */
export function FichaDeTrabajoVista({
  token,
  organizationId,
  branchId,
  veCostos,
  id,
  empresa,
  onCobrar,
  onVolver,
  onAbrir,
  onAviso,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  veCostos: boolean;
  id: string;
  empresa: string;
  /** Abre Ventas con lo del trabajo cargado; sin permiso de vender no está. */
  onCobrar?: (cobro: CobroParaVentas) => void;
  onVolver: () => void;
  onAbrir: (id: string) => void;
  onAviso: (mensaje: string) => void;
}) {
  const [leida, setFicha] = useRecordado<FichaDeTrabajo>("trabajo", id);
  // `useRecordado` deja lo anterior al cambiar de clave: nunca otro trabajo.
  const t = leida?.id === id ? leida : undefined;
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [abierto, setAbierto] = useState<Abierto>();
  const { enviando, unaVez } = useUnaVez();

  const leer = useCallback(
    async () => setFicha(await getTrabajo(token, organizationId, id)),
    [token, organizationId, id, setFicha],
  );
  useEffect(() => {
    let vigente = true;
    void getTrabajo(token, organizationId, id)
      .then((nueva) => vigente && setFicha(nueva))
      .catch(() => vigente && setFallo(true));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, id, intento, setFicha, setFallo]);

  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      onVolver();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onVolver]);

  const listo = async (mensaje: string) => {
    // Ya se guardó: si la lectura falla, no es un error de lo que se hizo.
    await leer().catch(() => undefined);
    setAbierto(undefined);
    onAviso(mensaje);
  };
  const intentar = (accion: () => Promise<void>) =>
    void unaVez(async () => {
      try {
        await accion();
      } catch (causa) {
        onAviso(causa instanceof Error ? causa.message : "No se pudo guardar.");
      }
    });

  const volver = (
    <Boton icono={<ArrowLeft size={15} />} tecla="Esc" onClick={onVolver}>
      Trabajos
    </Boton>
  );
  if (!t)
    return (
      <div className="flex flex-1 flex-col items-start gap-4">
        {volver}
        <div className="grid w-full flex-1 place-items-center p-10">
          {fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <p className="aparece-si-tarda text-sm text-slate-500">
              Cargando el trabajo…
            </p>
          )}
        </div>
      </div>
    );

  const suyo = aCargoDelCliente(t);
  const deLaObraSocial = BigInt(t.coberturaMinor);
  const faltaCobrar = !t.cobrado && suyo > 0n;
  const aCuenta = BigInt(t.cobro?.aCuentaMinor ?? 0);
  const debe = BigInt(t.saldoDelClienteMinor);
  // Lo que dejó a cuenta por este trabajo y todavía figura en su saldo.
  const restaDeEste = aCuenta > 0n && debe > 0n;
  const entrega = cuandoSeEntrega(t.estado, t.dias);
  const vivo = t.puedeCambiar && !t.anulado;
  // Cobrar pide el permiso de vender, no el de cargar trabajos.
  const seCobra = onCobrar && !t.anulado;
  const { receta } = t;

  const cobrar = (parte: ParteDeCobro) =>
    intentar(async () => {
      const cobro = await getCobro(token, organizationId, branchId, parte, [
        t.id,
      ]);
      onCobrar?.(cobro);
    });
  const pasar = (estado: Exclude<EstadoDeTrabajo, "ANULADO">) =>
    intentar(async () => {
      await pasarTrabajo(token, organizationId, t, estado);
      await listo(
        `Trabajo N° ${t.numero}: ${nombreDeEstado(estado).toLocaleLowerCase("es")}.`,
      );
    });
  const atras = PASO_ATRAS[t.estado];
  const hoja = abierto?.que === "imprimir" ? abierto.hoja : undefined;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-4 p-4">
          {volver}
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900">
              Trabajo N° {t.numero}
              <Marca tono={TONO_DE_ESTADO[t.estado]}>
                {nombreDeEstado(t.estado)}
              </Marca>
              {entrega ? (
                <Marca tono={entrega.tono}>{entrega.texto}</Marca>
              ) : null}
            </h2>
            <p className="mt-0.5 text-sm text-slate-700">
              <strong className="font-semibold">{t.cliente.name}</strong>
              {t.cliente.phone ? ` · ${t.cliente.phone}` : ""}
            </p>
            <p className="mt-0.5 text-sm text-slate-500">
              {nombreDeTipoDeTrabajo(t.tipo)}
              {t.prometidoPara
                ? ` · Prometido para el ${fechaCorta(t.prometidoPara)}`
                : ""}
            </p>
          </div>
          {vivo ? (
            <>
              {t.estado === "LISTO" ? (
                <Boton
                  icono={<MessageCircle size={15} />}
                  onClick={() => setAbierto({ que: "avisar" })}
                >
                  {t.avisadoEn ? "Avisar de nuevo" : "Avisar que está listo"}
                </Boton>
              ) : null}
              {PASOS[t.estado].map(({ estado, texto }, i) => (
                <Boton
                  key={estado}
                  variante={i ? "secundario" : "primario"}
                  icono={ICONO_DEL_PASO[estado]}
                  disabled={enviando}
                  onClick={() =>
                    estado === "ENTREGADO" && (faltaCobrar || restaDeEste)
                      ? setAbierto({ que: "entregar" })
                      : pasar(estado)
                  }
                >
                  {texto}
                </Boton>
              ))}
            </>
          ) : null}
        </div>
        <Camino trabajo={t} />
        {t.anulado ? (
          <p className="mx-4 mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            Anulado el {fechaYHora(t.anulado.fecha)}: {t.anulado.motivo}
          </p>
        ) : null}
      </header>

      <div className="flex flex-wrap gap-2">
        {seCobra && faltaCobrar ? (
          <Boton
            variante="suave"
            icono={<ShoppingCart size={15} />}
            ayuda="Abre Ventas con todo cargado. Puede dejar una seña y el resto a cuenta."
            disabled={enviando}
            onClick={() => cobrar("CLIENTE")}
          >
            Cobrar {pesos(suyo)}
          </Boton>
        ) : null}
        {seCobra && deLaObraSocial > 0n && !t.coberturaCobrada ? (
          <Boton
            icono={<HandCoins size={15} />}
            ayuda="Abre Ventas a nombre de la obra social. Para juntar varios trabajos, usá la pestaña Obras sociales."
            disabled={enviando}
            onClick={() => cobrar("OBRA_SOCIAL")}
          >
            Cargar a {t.obraSocial?.name ?? "la obra social"}
          </Boton>
        ) : null}
        <Boton
          icono={<Printer size={15} />}
          onClick={() => setAbierto({ que: "imprimir", hoja: "orden" })}
        >
          Para el laboratorio
        </Boton>
        <Boton
          icono={<Copy size={15} />}
          ayuda="Copia el pedido en texto para pegarlo en el WhatsApp o el mail del laboratorio."
          onClick={() =>
            intentar(async () => {
              await navigator.clipboard.writeText(ordenEnTexto(t, empresa));
              onAviso("Pedido copiado: pegalo en el mensaje al laboratorio.");
            })
          }
        >
          Copiar el pedido
        </Boton>
        <Boton
          icono={<Printer size={15} />}
          onClick={() => setAbierto({ que: "imprimir", hoja: "retiro" })}
        >
          Para el cliente
        </Boton>
        {vivo ? (
          <Boton
            icono={<Pencil size={15} />}
            onClick={() => setAbierto({ que: "editar" })}
          >
            Editar
          </Boton>
        ) : null}
        {t.puedeCambiar ? (
          <Boton
            icono={<CopyPlus size={15} />}
            ayuda="Carga otro trabajo con lo mismo: para reponer lentes o hacer un segundo par."
            onClick={() => setAbierto({ que: "repetir" })}
          >
            Hacer otro igual
          </Boton>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta titulo="Qué lleva">
          <ul className="divide-y divide-slate-100 text-sm">
            {t.renglones.map((r, i) => (
              <li
                key={`${r.productId ?? r.descripcion}:${i}`}
                className="flex justify-between gap-3 py-2"
              >
                <span className="min-w-0 text-slate-800">
                  {r.cantidad > 1 ? `${r.cantidad} x ` : ""}
                  {r.descripcion}
                </span>
                <span className="whitespace-nowrap font-medium text-slate-900 tabular-nums">
                  {pesos(BigInt(r.precioMinor) * BigInt(r.cantidad))}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid gap-1 border-t border-slate-200 pt-3 text-sm tabular-nums">
            <Fila que="Total">{pesos(t.totalMinor)}</Fila>
            {deLaObraSocial > 0n ? (
              <Fila
                que={`Cubre ${t.obraSocial?.name ?? "la obra social"}`}
                detalle={[
                  t.afiliado ? `Afiliado ${t.afiliado}` : null,
                  t.autorizacion ? `Autorización ${t.autorizacion}` : null,
                  t.cobroDeObraSocial
                    ? comoSeCobro(t.cobroDeObraSocial)
                    : "Todavía no se le cargó",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {pesos(deLaObraSocial)}
              </Fila>
            ) : null}
            <Fila
              que="Paga el cliente"
              fuerte
              detalle={
                t.cobro
                  ? comoSeCobro(t.cobro)
                  : suyo > 0n
                    ? "Todavía no se cobró"
                    : "No tiene nada que pagar"
              }
            >
              {pesos(suyo)}
            </Fila>
            {debe > 0n ? (
              <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Debe {pesos(debe)} en su cuenta corriente. Se cobra desde
                Cuentas corrientes.
              </p>
            ) : null}
          </dl>
        </Tarjeta>

        <Tarjeta
          titulo={receta ? `Receta · ${nombreDeUso(receta.uso)}` : "Receta"}
          {...(receta
            ? {
                accion: (
                  <Boton
                    icono={<Printer size={15} />}
                    onClick={() =>
                      setAbierto({ que: "imprimir", hoja: "receta" })
                    }
                  >
                    Copia
                  </Boton>
                ),
              }
            : {})}
        >
          {receta ? (
            <>
              <TablaDeGraduacion
                graduacion={receta.graduacion}
                uso={receta.uso}
              />
              <p className="mt-2 text-xs text-slate-500">
                {[
                  `Del ${fechaCorta(receta.fecha)}`,
                  receta.medico,
                  receta.matricula ? `Mat. ${receta.matricula}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {receta.notas ? (
                <p className="mt-2 text-sm whitespace-pre-wrap break-words text-slate-600">
                  {receta.notas}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Este trabajo va sin receta: no figura en el libro recetario.
            </p>
          )}
        </Tarjeta>

        <Tarjeta titulo="Detalle" className="xl:col-span-2">
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["Laboratorio", t.laboratorio?.name],
                [
                  "Costo del laboratorio",
                  t.costoMinor ? pesos(t.costoMinor) : null,
                ],
                ["Tipo de cristal", t.tipoDeCristal],
                ["Material", t.material],
                ["Tratamientos", t.tratamientos.join(", ")],
                ["Medidas del armazón", t.medidas],
                ["Domicilio", t.domicilio],
                ["Reponer el", t.reponerEl && fechaCorta(t.reponerEl)],
                [
                  "Avisado que está listo",
                  t.avisadoEn && fechaYHora(t.avisadoEn),
                ],
                ["Lo cargó", `${t.cargadoPor}, ${fechaYHora(t.creadoEn)}`],
              ] as const
            )
              .filter(([, valor]) => valor)
              .map(([que, valor]) => (
                <div key={que} className="min-w-0">
                  <dt className="text-xs text-slate-500">{que}</dt>
                  <dd className="break-words text-slate-800">{valor}</dd>
                </div>
              ))}
          </dl>
          {t.indicaciones ? (
            <Texto titulo="Indicaciones para el laboratorio">
              {t.indicaciones}
            </Texto>
          ) : null}
          {t.notas ? <Texto titulo="Notas internas">{t.notas}</Texto> : null}
          {vivo && (atras || t.estado !== "ENTREGADO") ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              {atras ? (
                <Boton
                  icono={<Undo2 size={15} />}
                  disabled={enviando}
                  onClick={() => pasar(atras)}
                >
                  Volver a «{nombreDeEstado(atras)}»
                </Boton>
              ) : null}
              {t.estado !== "ENTREGADO" ? (
                <Boton
                  variante="peligro"
                  icono={<Ban size={15} />}
                  onClick={() => setAbierto({ que: "anular" })}
                >
                  Anular
                </Boton>
              ) : null}
            </div>
          ) : null}
        </Tarjeta>
      </div>

      {abierto?.que === "editar" || abierto?.que === "repetir" ? (
        <EditorDeTrabajo
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          veCostos={veCostos}
          {...(abierto.que === "editar" ? { trabajo: t } : { repetir: t })}
          onCerrar={() => setAbierto(undefined)}
          onGuardado={async (mensaje, guardado) => {
            await listo(mensaje);
            if (guardado !== t.id) onAbrir(guardado);
          }}
        />
      ) : null}
      {abierto?.que === "anular" ? (
        <AnularConMotivo
          titulo={`Anular trabajo N° ${t.numero}`}
          explicacion={
            t.cobrado || t.coberturaCobrada
              ? "El trabajo queda anulado, con el motivo, y no se borra. La venta con la que se cobró sigue: si hay que devolver la plata, anulala o hacele la nota de crédito desde el historial de Ventas."
              : "El trabajo queda anulado, con el motivo, y no se borra."
          }
          ejemplo="Ej.: el cliente se arrepintió"
          boton="Anular trabajo"
          onCerrar={() => setAbierto(undefined)}
          onAnular={async (motivo) => {
            await anularTrabajo(token, organizationId, t.id, motivo);
            await listo(`Trabajo N° ${t.numero} anulado.`);
          }}
        />
      ) : null}
      {abierto?.que === "avisar" ? (
        <AvisarDueno
          dueno={t.cliente}
          mensaje={t.mensajeDeRetiro}
          onCerrar={() => setAbierto(undefined)}
          onAbierto={async () => {
            await marcarAviso(
              token,
              organizationId,
              "RETIRAR",
              t.id,
              "AVISADO",
            );
            await listo("Aviso anotado.");
          }}
        />
      ) : null}
      {abierto?.que === "entregar" ? (
        <PayableDialog
          title={`Entregar trabajo N° ${t.numero}`}
          icono={<PackageCheck size={20} />}
          onClose={() => setAbierto(undefined)}
        >
          <p className="text-sm text-slate-700">
            {faltaCobrar ? (
              <>
                Todavía no se cobró:{" "}
                <strong className="font-semibold">{pesos(suyo)}</strong>.
              </>
            ) : (
              <>
                {t.cliente.name} debe{" "}
                <strong className="font-semibold">{pesos(debe)}</strong> en su
                cuenta corriente. De este trabajo quedaron {pesos(aCuenta)} a
                cuenta.
              </>
            )}
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Boton
              icono={<X size={15} />}
              tecla="Esc"
              onClick={() => setAbierto(undefined)}
            >
              Cancelar
            </Boton>
            <Boton
              variante={faltaCobrar && onCobrar ? "secundario" : "primario"}
              icono={<Check size={15} />}
              disabled={enviando}
              onClick={() => pasar("ENTREGADO")}
            >
              Entregar igual
            </Boton>
            {faltaCobrar && onCobrar ? (
              <Boton
                variante="primario"
                icono={<ShoppingCart size={15} />}
                disabled={enviando}
                onClick={() => cobrar("CLIENTE")}
              >
                Cobrar ahora
              </Boton>
            ) : null}
          </div>
        </PayableDialog>
      ) : null}
      {hoja ? (
        <A4PreviewDialog
          title={`${TITULO_DE_HOJA[hoja]} · Trabajo N° ${t.numero}`}
          html={
            hoja === "orden"
              ? hojaDeOrden(t, empresa)
              : hoja === "retiro"
                ? hojaDeRetiro(t, empresa)
                : hojaDeReceta(receta!, empresa, t.tecnico)
          }
          onClose={() => setAbierto(undefined)}
        />
      ) : null}
    </div>
  );
}

const CAMINO = ["A_PEDIR", "EN_LABORATORIO", "LISTO", "ENTREGADO"] as const;

/** Los cuatro pasos con la fecha en que se hizo cada uno. */
function Camino({ trabajo: t }: { trabajo: FichaDeTrabajo }) {
  if (t.anulado) return null;
  const actual = CAMINO.indexOf(t.estado as (typeof CAMINO)[number]);
  const cuando = [t.creadoEn, t.enLaboratorioEn, t.listoEn, t.entregadoEn];
  return (
    <ol className="grid grid-cols-4 gap-1 border-t border-slate-100 px-4 py-3">
      {CAMINO.map((paso, i) => {
        const fecha = cuando[i];
        const hecho = i <= actual;
        return (
          <li
            key={paso}
            aria-current={i === actual ? "step" : undefined}
            className="min-w-0 text-center"
          >
            <span
              className={`mb-1.5 block h-1.5 rounded-full ${hecho ? "bg-teal-600" : "bg-slate-200"}`}
            />
            <span
              className={`block text-xs leading-tight ${i === actual ? "font-semibold text-slate-900" : hecho ? "text-slate-600" : "text-slate-500"}`}
            >
              {i === 0 ? "Cargado" : nombreDeEstado(paso)}
            </span>
            {hecho && fecha ? (
              <span className="block text-[11px] text-slate-500">
                {fechaCorta(hoyArgentina(new Date(fecha)))}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function Marca({
  tono,
  children,
}: {
  tono: keyof typeof TONOS_DE_TRABAJO;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONOS_DE_TRABAJO[tono]}`}
    >
      {children}
    </span>
  );
}

function Tarjeta({
  titulo,
  accion,
  className = "",
  children,
}: {
  titulo: string;
  accion?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
    >
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-800">{titulo}</h3>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Fila({
  que,
  detalle,
  fuerte = false,
  children,
}: {
  que: string;
  detalle?: string;
  fuerte?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="min-w-0 text-slate-600">
        <span className={fuerte ? "font-semibold text-slate-900" : ""}>
          {que}
        </span>
        {detalle ? (
          <span className="block text-xs text-slate-500">{detalle}</span>
        ) : null}
      </dt>
      <dd
        className={`whitespace-nowrap ${fuerte ? "font-semibold text-marca-535" : "text-slate-800"}`}
      >
        {children}
      </dd>
    </div>
  );
}

function Texto({ titulo, children }: { titulo: string; children: string }) {
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <p className="text-xs text-slate-500">{titulo}</p>
      <p className="text-sm whitespace-pre-wrap break-words text-slate-800">
        {children}
      </p>
    </div>
  );
}
