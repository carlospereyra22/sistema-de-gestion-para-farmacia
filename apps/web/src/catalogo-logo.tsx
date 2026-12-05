import { useEffect, useRef, useState } from "react";
import { FileUp, RotateCcw, Store } from "lucide-react";

import { Boton } from "./boton";
import { getTicketHeader } from "./lib/api";
import {
  getLogoCatalogo,
  guardarLogoCatalogo,
  type LogosCatalogo,
} from "./lib/catalogo-online-api";
import { logoDeLaFarmaciaParaCatalogo } from "./lib/logo-de-la-farmacia";
import { prepareProductImage } from "./lib/prepare-product-image";

/**
 * Logo del catálogo online (SISTEMA-125). Por defecto, el de la farmacia (el
 * del Comprobante A4); se puede elegir uno propio para el catálogo. "Usar el
 * de la farmacia" está siempre y copia el logo de Organización → Datos
 * generales (SISTEMA-133). Se guarda al elegirlo, aparte del botón Guardar.
 */
export function CatalogoLogo({
  token,
  organizationId,
  onError,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  onError: (message: string) => void;
  onGuardado: (mensaje: string) => void;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const [logos, setLogos] = useState<LogosCatalogo>();
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void getLogoCatalogo(token, organizationId)
      .then(setLogos)
      .catch((cause: unknown) =>
        onError(cause instanceof Error ? cause.message : String(cause)),
      );
  }, [token, organizationId, onError]);

  const guardar = async (dataUrl: string | null, mensaje: string) => {
    setOcupado(true);
    try {
      setLogos(await guardarLogoCatalogo(token, organizationId, dataUrl));
      onGuardado(mensaje);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const elegir = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await prepareProductImage(file);
      await guardar(dataUrl, "Logo del catálogo guardado.");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (archivo.current) archivo.current.value = "";
    }
  };

  const usarElDeLaFarmacia = async () => {
    setOcupado(true);
    try {
      const encabezado = await getTicketHeader(token, organizationId);
      const logo = await logoDeLaFarmaciaParaCatalogo(
        encabezado.logoImage,
        logos?.deLaFarmacia,
      );
      if (!logo)
        throw new Error(
          "La farmacia no tiene logo. Cargalo en Organización → Datos generales.",
        );
      setLogos(await guardarLogoCatalogo(token, organizationId, logo));
      onGuardado("El catálogo usa el logo de la farmacia.");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const actual = logos?.propio ?? logos?.deLaFarmacia ?? null;
  const origen = !logos
    ? "Cargando…"
    : logos.propio
      ? "Logo propio del catálogo."
      : logos.deLaFarmacia
        ? "Es el logo de la farmacia (el del Comprobante A4)."
        : "La farmacia no tiene logo: se ve un ícono con sus colores.";

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
      {actual ? (
        <img
          src={actual}
          alt="Logo del catálogo"
          className="size-16 shrink-0 rounded-xl object-contain ring-1 ring-slate-200"
        />
      ) : (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white">
          <Store size={26} aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-800">Logo del catálogo</p>
        <p className="text-xs text-slate-500">
          Lo ven tus clientes arriba del catálogo. {origen}
        </p>
      </div>
      <input
        ref={archivo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Logo del catálogo"
        className="hidden"
        onChange={(event) => void elegir(event.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-2">
        <Boton
          icono={<RotateCcw size={15} />}
          disabled={ocupado || !logos}
          onClick={() => void usarElDeLaFarmacia()}
        >
          Usar el de la farmacia
        </Boton>
        <Boton
          variante="suave"
          icono={<FileUp size={15} />}
          disabled={ocupado || !logos}
          onClick={() => archivo.current?.click()}
        >
          {logos?.propio ? "Cambiar logo" : "Elegir otro logo"}
        </Boton>
      </div>
    </section>
  );
}
