import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";

import { Boton } from "./boton";
import { CustomerEditor } from "./customer-editor";
import { getNombresDeListas, getParties, type Party } from "./lib/api";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { SearchableSaleSelect } from "./searchable-sale-select";

/**
 * Buscador de clientes para un formulario, con el alta ahí mismo. El alta es
 * otro formulario: va afuera de éste y nada de lo que pasa ahí le llega.
 */
export function ElegirCliente({
  token,
  organizationId,
  branchId,
  etiqueta,
  placeholder = "Buscá al cliente por nombre, documento o teléfono…",
  nuevo = "Cliente nuevo",
  valor,
  inicial,
  opcional = false,
  onElegir,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  etiqueta: string;
  placeholder?: string;
  nuevo?: string;
  valor: string;
  /** El que ya estaba, por si ahora está dado de baja. */
  inicial?: { id: string; name: string };
  opcional?: boolean;
  onElegir: (id: string, cliente?: Party) => void;
}) {
  const memoria = useMemoriaDePantallas();
  const [clientes, setClientes] = useState<Party[]>(memoria?.clientes ?? []);
  const [listas, setListas] = useState<{ id: string; name: string }[]>([]);
  const [alta, setAlta] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    void getParties(token, organizationId, "customers")
      .then((leidos) => {
        if (!vigente) return;
        if (memoria) memoria.clientes = leidos;
        setClientes(leidos);
      })
      .catch(() => undefined);
    void getNombresDeListas(token, organizationId)
      .then((leidas) => vigente && setListas(leidas))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [memoria, token, organizationId]);

  const opciones = useMemo(() => {
    const activos = clientes
      .filter((c) => c.active)
      .map((c) => ({
        value: c.id,
        label: [c.name, c.billingTaxId || c.document, c.billingPhone]
          .filter(Boolean)
          .join(" · "),
      }));
    return [
      ...(opcional ? [{ value: "", label: "Ninguna" }] : []),
      ...(inicial && !activos.some((o) => o.value === inicial.id)
        ? [{ value: inicial.id, label: inicial.name }]
        : []),
      ...activos,
    ];
  }, [clientes, inicial, opcional]);

  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        {/* El selector trae su margen de arriba: el título ya dejó el suyo. */}
        <div className="-mt-1 min-w-0 flex-1 basis-60">
          <SearchableSaleSelect
            floatingOptions
            label={etiqueta}
            placeholder={placeholder}
            value={valor}
            options={opciones}
            maxResults={30}
            onChange={(id) =>
              onElegir(
                id,
                clientes.find((c) => c.id === id),
              )
            }
          />
        </div>
        <Boton
          variante="suave"
          icono={<Plus size={15} />}
          onClick={() => setAlta(true)}
        >
          {nuevo}
        </Boton>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-rose-700">
          {error}
        </p>
      ) : null}
      {alta
        ? createPortal(
            <div
              onSubmit={(evento) => evento.stopPropagation()}
              onKeyDown={(evento) => evento.stopPropagation()}
            >
              <CustomerEditor
                customers={clientes}
                priceLists={listas}
                token={token}
                organizationId={organizationId}
                {...(branchId ? { branchId } : {})}
                onClose={() => setAlta(false)}
                onSaved={(id) => {
                  // La lista nueva primero: si no, se ve un instante sin su nombre.
                  void getParties(token, organizationId, "customers")
                    .then((leidos) => {
                      if (memoria) memoria.clientes = leidos;
                      setClientes(leidos);
                      setError("");
                      onElegir(
                        id,
                        leidos.find((c) => c.id === id),
                      );
                    })
                    .catch(() =>
                      setError(
                        "El cliente se guardó, pero no se pudo actualizar la lista. Cerrá y volvé a abrir.",
                      ),
                    )
                    .finally(() => setAlta(false));
                }}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
