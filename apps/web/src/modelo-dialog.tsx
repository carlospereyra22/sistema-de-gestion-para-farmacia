import { useEffect, useRef, useState } from "react";
import { Loader2, Save, Shirt, Tags, X } from "lucide-react";
import { IconoLaboratorio } from "./icono-laboratorio";

import { Boton } from "./boton";
import {
  getCatalogOptions,
  updateCatalogProductImage,
  type CatalogOptions,
} from "./lib/api";
import { useTextosDelRubro } from "./lib/empresas";
import { typedCostMinor } from "./lib/lot-cost";
import {
  armarCombinaciones,
  borradorDeModelo,
  claveDe,
  precioEscrito,
  textoDeCombinacion,
  unidadesDe,
  combinacionesNuevas,
  conPropuestas,
  type BorradorDeModelo,
  type Modelo,
} from "./lib/modelos";
import {
  avisoDeFotos,
  editarModelo,
  getModelo,
  pedirCodigosInternos,
  subirFotos,
} from "./lib/modelos-api";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { ProductImageEditor } from "./product-image";
import { PayableDialog, field } from "./supplier-payables/dialog";
import { TablaDeCodigos, TallesYColores } from "./talles-y-colores";

const errorDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar la operación.";
/** 950000 → "9.500" o "9.500,50", como se escribe en un importe. */
const importe = (minor: string | null) =>
  minor === null
    ? ""
    : (Number(minor) / 100).toLocaleString("es-AR", {
        minimumFractionDigits: Number(minor) % 100 ? 2 : 0,
      });

type Fila = { precio: string; codigo: string };

/**
 * «Talles y colores» de un modelo ya cargado: nombre, categoría y marca de
 * todas, precio y código de cada una, y sumar talles o colores nuevos.
 */
export function ModeloDialog({
  token,
  organizationId,
  branchId,
  sucursal,
  modeloId,
  puedeCargarStock,
  puedeCambiarPrecios,
  onClose,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sucursal: string;
  modeloId: string;
  puedeCargarStock: boolean;
  puedeCambiarPrecios: boolean;
  onClose: () => void;
  /** Con un aviso si alguna foto no se subió. */
  onGuardado: (aviso?: string) => void;
}) {
  const t = useTextosDelRubro();
  const [modelo, setModelo] = useState<Modelo>();
  const [opciones, setOpciones] = useState<CatalogOptions>();
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState("");
  const [marca, setMarca] = useState("");
  const [filas, setFilas] = useState<Record<string, Fila>>({});
  const [paraTodas, setParaTodas] = useState("");
  const [escrito, setBorrador] = useState<BorradorDeModelo>();
  // Con permiso para cargar stock se suman sólo las que tienen (SISTEMA-209).
  const borrador = escrito && { ...escrito, soloConStock: puedeCargarStock };
  const [costo, setCosto] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);

  useEffect(() => {
    const control = new AbortController();
    Promise.all([
      getModelo(token, organizationId, modeloId, branchId, control.signal),
      getCatalogOptions(token, organizationId),
    ])
      .then(([leido, listas]) => {
        if (control.signal.aborted) return;
        setModelo(leido);
        setOpciones(listas);
        setNombre(leido.nombre);
        setCategoria(leido.categoryId ?? "");
        setMarca(leido.laboratoryId ?? "");
        setFilas(
          Object.fromEntries(
            leido.combinaciones.map((c) => [
              c.productId,
              { precio: importe(c.priceMinor), codigo: c.barcode ?? "" },
            ]),
          ),
        );
        setBorrador(borradorDeModelo(leido));
      })
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(errorDe(causa));
      });
    return () => control.abort();
  }, [token, organizationId, modeloId, branchId]);

  const guardar = async () => {
    if (!modelo || !borrador || enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError("");
    try {
      const claves = new Set(
        modelo.combinaciones.map((c) =>
          claveDe({ talle: c.talle ?? "", color: c.color ?? "" }),
        ),
      );
      const nuevas = armarCombinaciones(borrador, claves);
      if (nuevas.some((n) => n.quantity) && !costo.trim())
        throw new Error("Falta el costo de las unidades nuevas.");
      const cambios = modelo.combinaciones.flatMap((c) => {
        const fila = filas[c.productId]!;
        const priceMinor = precioEscrito(fila.precio, textoDeCombinacion(c));
        const otroPrecio =
          priceMinor !== undefined && String(priceMinor) !== c.priceMinor;
        const otroCodigo = fila.codigo.trim() !== (c.barcode ?? "");
        return otroPrecio || otroCodigo
          ? [
              {
                productId: c.productId,
                ...(otroPrecio ? { priceMinor } : {}),
                ...(otroCodigo ? { barcode: fila.codigo.trim() } : {}),
              },
            ]
          : [];
      });
      const { productos } = await editarModelo(
        token,
        organizationId,
        modeloId,
        {
          ...(nombre.trim() === modelo.nombre ? {} : { nombre }),
          ...(categoria === (modelo.categoryId ?? "")
            ? {}
            : { categoryId: categoria || null }),
          ...(marca === (modelo.laboratoryId ?? "")
            ? {}
            : { laboratoryId: marca || null }),
          cambios,
          nuevas,
          branchId,
          generarCodigos: borrador.generarCodigos,
          ...(costo.trim()
            ? { unitCostMinor: Number(typedCostMinor(costo)) }
            : {}),
        },
      );
      const fallaron = await subirFotos(
        token,
        organizationId,
        productos,
        borrador,
      );
      onGuardado(fallaron ? avisoDeFotos(fallaron) : undefined);
    } catch (causa) {
      setError(errorDe(causa));
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  };

  const cerrar = () => {
    if (!enCurso.current) onClose();
  };
  return (
    <PayableDialog
      title="Talles y colores"
      icono={<Shirt size={20} />}
      amplio
      onClose={cerrar}
    >
      {!modelo || !borrador ? (
        !error && (
          <p className="aparece-si-tarda flex items-center gap-2 py-6 text-sm text-slate-500">
            <Loader2 size={15} className="animate-spin" /> Cargando…
          </p>
        )
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-1">
              Nombre
              <input
                value={nombre}
                maxLength={120}
                onChange={(e) => setNombre(e.target.value)}
                className={`mt-1 font-normal ${field}`}
              />
            </label>
            <div className="min-w-0">
              <p className="mb-1 text-sm font-medium text-slate-700">
                Categoría
              </p>
              <ProductFilterSelect
                compact
                label="Categoría"
                icon={<Tags size={16} />}
                value={categoria}
                options={[
                  { value: "", label: "Sin categoría" },
                  ...(opciones?.categories ?? []).map((o) => ({
                    value: o.id,
                    label: o.path ?? o.name,
                  })),
                ]}
                onChange={setCategoria}
              />
            </div>
            <div className="min-w-0">
              <p className="mb-1 text-sm font-medium text-slate-700">
                {t("Laboratorio")}
              </p>
              <ProductFilterSelect
                compact
                label={t("Laboratorio")}
                icon={<IconoLaboratorio size={16} />}
                value={marca}
                options={[
                  { value: "", label: t("Sin laboratorio") },
                  ...(opciones?.laboratories ?? []).map((o) => ({
                    value: o.id,
                    label: o.name,
                  })),
                ]}
                onChange={setMarca}
              />
            </div>
          </div>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-800">
                Códigos y precio
              </h3>
              {puedeCambiarPrecios && (
                <div className="flex items-end gap-2">
                  <MoneyInput
                    label="Mismo precio para todas"
                    labelClassName="block w-44 text-sm text-slate-600"
                    required={false}
                    value={paraTodas}
                    onChange={setParaTodas}
                  />
                  <Boton
                    icono={<Tags size={15} />}
                    disabled={!paraTodas.trim()}
                    onClick={() => {
                      setFilas((antes) =>
                        Object.fromEntries(
                          Object.entries(antes).map(([id, fila]) => [
                            id,
                            { ...fila, precio: paraTodas },
                          ]),
                        ),
                      );
                      setParaTodas("");
                    }}
                  >
                    Poner a todas
                  </Boton>
                </div>
              )}
            </div>
            <TablaDeCodigos
              corta
              precioFijo={!puedeCambiarPrecios}
              filas={modelo.combinaciones.map((c) => {
                const fila = filas[c.productId]!;
                const cambiar = (cambio: Partial<Fila>) =>
                  setFilas((antes) => ({
                    ...antes,
                    [c.productId]: { ...antes[c.productId]!, ...cambio },
                  }));
                return {
                  id: c.productId,
                  foto: (
                    <ProductImageEditor
                      token={token}
                      organizationId={organizationId}
                      productId={c.productId}
                      version={c.foto ?? undefined}
                      name={`${modelo.nombre} · ${textoDeCombinacion(c)}`}
                      onSave={(imagen) =>
                        updateCatalogProductImage(
                          token,
                          organizationId,
                          c.productId,
                          imagen,
                        )
                      }
                      onGuardadas={() =>
                        // Otra fecha: la miniatura se vuelve a pedir.
                        setModelo(
                          (antes) =>
                            antes && {
                              ...antes,
                              combinaciones: antes.combinaciones.map((otra) =>
                                otra.productId === c.productId
                                  ? { ...otra, foto: new Date().toISOString() }
                                  : otra,
                              ),
                            },
                        )
                      }
                    />
                  ),
                  talle: c.talle ?? "",
                  color: c.color ?? "",
                  detalle: c.activo
                    ? `Hay ${c.disponible.toLocaleString("es-AR")}`
                    : "Archivada en esta sucursal",
                  interno: c.codigoInterno ?? undefined,
                  precio: fila.precio,
                  codigo: fila.codigo,
                  onPrecio: (precio: string) => cambiar({ precio }),
                  onCodigo: (codigo: string) => cambiar({ codigo }),
                };
              })}
            />
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-800">
              Agregar talles o colores
            </h3>
            <p className="mb-4 mt-1 text-sm text-slate-500">
              Toman la categoría, el precio y la foto del modelo. Las unidades
              de las que ya están se cargan en Inventario.
            </p>
            <TallesYColores
              valor={borrador}
              onChange={setBorrador}
              guardadas={modelo.combinaciones}
              pedirCodigos={(cantidad, signal) =>
                pedirCodigosInternos(token, organizationId, cantidad, signal)
              }
              onCodigos={(codigos) =>
                setBorrador((antes) => antes && conPropuestas(antes, codigos))
              }
              precioMinor={
                modelo.combinaciones[0]?.priceMinor
                  ? BigInt(modelo.combinaciones[0].priceMinor)
                  : null
              }
              sucursal={sucursal}
              costo={
                unidadesDe(combinacionesNuevas(borrador), borrador) > 0 && (
                  <MoneyInput
                    label="Costo de cada unidad nueva"
                    labelClassName="mt-3 block w-56 text-sm text-slate-600"
                    value={costo}
                    onChange={setCosto}
                  />
                )
              }
            />
          </section>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {error}
        </p>
      )}
      <footer className="mt-6 flex flex-wrap justify-end gap-2">
        <Boton
          icono={<X size={15} />}
          tecla="Esc"
          disabled={guardando}
          onClick={cerrar}
        >
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<Save size={15} />}
          disabled={!modelo || guardando}
          onClick={() => void guardar()}
        >
          {guardando ? "Guardando…" : "Guardar"}
        </Boton>
      </footer>
    </PayableDialog>
  );
}
