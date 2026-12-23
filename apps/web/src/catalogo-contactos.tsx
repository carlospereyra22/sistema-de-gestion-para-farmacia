import { useCallback, useEffect, useState } from "react";
import { Check, Download, Mail, RotateCcw } from "lucide-react";
import type { ContactoDelCatalogo, TipoDeContacto } from "@gestion/contracts";

import { Boton } from "./boton";
import { Segmentos } from "./catalogo-diseno-piezas";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableRow,
  StatusLabel,
} from "./data-table";
import {
  getContactosDelCatalogo,
  getMailsDeNovedades,
  marcarContactoAtendido,
  type ResumenDeContactos,
} from "./lib/catalogo-online-api";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { fechaDeContacto, mailsEnCsv } from "./lib/contactos-catalogo";
import { descargar } from "./lib/finanzas";
import { Espera } from "./espera";
import { SinRespuesta } from "./sin-respuesta";
import { Pagination } from "./pagination";

/**
 * Lo que dejan los clientes en el pie del catálogo (SISTEMA-189): los mails para
 * recibir novedades y los pedidos de arrepentimiento, con su código de trámite.
 * Marcar uno como atendido no cancela ni devuelve nada: eso se hace en la venta.
 */
export function CatalogoContactos({
  token,
  organizationId,
  resumen,
  onCambio,
  onError,
}: {
  token: string;
  organizationId: string;
  resumen: ResumenDeContactos;
  /** Cambió la cantidad de pendientes. */
  onCambio: () => void;
  onError: (message: string) => void;
}) {
  const [tipo, setTipo] = useEnPantalla<TipoDeContacto>(
    "contactos.tipo",
    resumen.pendientes || !resumen.novedades ? "ARREPENTIMIENTO" : "NOVEDADES",
  );
  const [pagina, setPagina] = useEnPantalla("contactos.pagina", 1);
  const [lista, setLista] = useRecordado<{
    tipo: TipoDeContacto;
    total: number;
    porPagina: number;
    items: ContactoDelCatalogo[];
  }>("contactos", tipo, pagina);
  const [ocupado, setOcupado] = useState<string>();
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const [intento, setIntento] = useState(0);
  const falla = useCallback(
    (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : "Ocurrió un error."),
    [onError],
  );

  useEffect(() => {
    let vigente = true;
    getContactosDelCatalogo(token, organizationId, tipo, pagina)
      .then((datos) => {
        if (!vigente) return;
        setLista({ ...datos, tipo });
        setSinRespuesta(false);
      })
      .catch((cause: unknown) => {
        if (!vigente) return;
        setSinRespuesta(true);
        falla(cause);
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, tipo, pagina, falla, setLista, intento]);

  const marcar = async (contacto: ContactoDelCatalogo) => {
    setOcupado(contacto.id);
    try {
      const nuevo = await marcarContactoAtendido(
        token,
        organizationId,
        contacto.id,
        !contacto.atendidoEn,
      );
      setLista((antes) =>
        antes
          ? {
              ...antes,
              items: antes.items.map((c) => (c.id === nuevo.id ? nuevo : c)),
            }
          : antes,
      );
      onCambio();
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(undefined);
    }
  };

  const bajarMails = async () => {
    setOcupado("mails");
    try {
      descargar(
        "mails-novedades.csv",
        mailsEnCsv(await getMailsDeNovedades(token, organizationId)),
      );
    } catch (cause) {
      falla(cause);
    } finally {
      setOcupado(undefined);
    }
  };

  // Mientras llega el otro tipo no se muestran las filas del anterior.
  const actual = lista?.tipo === tipo ? lista : undefined;
  const novedades = tipo === "NOVEDADES";
  const vacio = actual ? null : sinRespuesta ? (
    <SinRespuesta
      onReintentar={() => {
        setSinRespuesta(false);
        setIntento((n) => n + 1);
      }}
    />
  ) : (
    <Espera>Cargando…</Espera>
  );
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full max-w-md">
          <Segmentos
            etiqueta="Ver"
            valor={tipo}
            opciones={[
              { value: "ARREPENTIMIENTO", label: "Arrepentimientos" },
              { value: "NOVEDADES", label: "Mails para novedades" },
            ]}
            onCambiar={(nuevo) => {
              setTipo(nuevo);
              setPagina(1);
            }}
          />
        </div>
        {novedades ? (
          <Boton
            icono={<Download size={15} />}
            disabled={ocupado === "mails" || !actual?.total}
            onClick={() => void bajarMails()}
          >
            Descargar mails
          </Boton>
        ) : null}
      </div>
      <p className="text-sm text-slate-600">
        {novedades
          ? "Los clientes que dejaron su mail en el pie del catálogo. El sistema no les escribe: descargalos para usarlos en tu programa de mails."
          : "Los clientes que pidieron cancelar una compra desde el catálogo. Contactalos y marcalos como atendidos; la devolución se hace desde la venta."}
      </p>
      {novedades ? (
        <DataTable
          label="Mails para novedades"
          columns={[{ label: "Mail" }, { label: "Fecha" }]}
        >
          {actual?.items.map((c) => (
            <DataTableRow key={c.id}>
              <DataTableCell>{c.mail}</DataTableCell>
              <DataTableCell numeric>{fechaDeContacto(c.fecha)}</DataTableCell>
            </DataTableRow>
          ))}
          {actual?.items.length ? null : (
            <DataTableEmpty colSpan={2}>
              {vacio ?? "Todavía nadie dejó su mail."}
            </DataTableEmpty>
          )}
        </DataTable>
      ) : (
        <DataTable
          label="Pedidos de arrepentimiento"
          minWidthClass="min-w-235"
          columns={[
            { label: "Código" },
            { label: "Cliente" },
            { label: "Pedido" },
            { label: "Detalle" },
            { label: "Fecha" },
            { label: "Estado" },
            { label: "Acciones", align: "right" },
          ]}
        >
          {actual?.items.map((c) => (
            <DataTableRow key={c.id}>
              <DataTableCell numeric className="font-semibold text-slate-800">
                {c.codigo}
              </DataTableCell>
              <DataTableCell>
                <CellText
                  primary={c.nombre ?? c.mail}
                  secondary={[c.mail, c.telefono].filter(Boolean).join(" · ")}
                />
              </DataTableCell>
              <DataTableCell>{c.pedido || "—"}</DataTableCell>
              <DataTableCell className="max-w-80 whitespace-pre-line break-words">
                {c.detalle || "—"}
              </DataTableCell>
              <DataTableCell numeric>{fechaDeContacto(c.fecha)}</DataTableCell>
              <DataTableCell>
                <StatusLabel tone={c.atendidoEn ? "ok" : "warning"}>
                  {c.atendidoEn ? "Atendido" : "Pendiente"}
                </StatusLabel>
              </DataTableCell>
              <DataTableCell align="right">
                <div className="flex justify-end gap-2">
                  <a
                    href={`mailto:${encodeURIComponent(c.mail)}?subject=${encodeURIComponent(`Arrepentimiento ${c.codigo ?? ""}`.trim())}`}
                    aria-label={`Escribirle a ${c.nombre ?? c.mail}`}
                    title="Escribirle un mail"
                    className="inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 text-teal-700 hover:bg-marca-970"
                  >
                    <Mail size={16} aria-hidden />
                  </a>
                  <Boton
                    icono={
                      c.atendidoEn ? (
                        <RotateCcw size={15} />
                      ) : (
                        <Check size={15} />
                      )
                    }
                    disabled={ocupado === c.id}
                    onClick={() => void marcar(c)}
                  >
                    {c.atendidoEn ? "Reabrir" : "Atendido"}
                  </Boton>
                </div>
              </DataTableCell>
            </DataTableRow>
          ))}
          {actual?.items.length ? null : (
            <DataTableEmpty colSpan={7}>
              {vacio ?? "No hay pedidos de arrepentimiento."}
            </DataTableEmpty>
          )}
        </DataTable>
      )}
      {actual && actual.total > actual.porPagina ? (
        <Pagination
          total={actual.total}
          currentPage={pagina}
          totalPages={Math.ceil(actual.total / actual.porPagina)}
          pageSize={actual.porPagina}
          noun={novedades ? "mails" : "pedidos"}
          label="Páginas de contactos"
          onChange={setPagina}
        />
      ) : null}
    </section>
  );
}
