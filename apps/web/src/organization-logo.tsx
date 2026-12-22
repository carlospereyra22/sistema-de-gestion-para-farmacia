import { useEffect, useMemo, useState } from "react";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { getTicketHeader } from "./lib/api";
import { logoPreview } from "./lib/ticket-logo";
import { applyOrganizationFavicon } from "./lib/organization-favicon";
import {
  logoRecordado,
  recordarFavicon,
  recordarLogo,
  type LogoGuardado,
} from "./lib/logo-recordado";

export function OrganizationLogo({
  token,
  organizationId,
  revision,
}: {
  token?: string;
  organizationId?: string;
  revision: number;
}) {
  const memoria = useMemoriaDePantallas();
  // El de la API o, mientras llega, el último que se vio en este navegador
  // (SISTEMA-144: antes se veía unos segundos el logo por defecto).
  const [logo, setLogo] = useState<
    (LogoGuardado & { organizationId: string }) | undefined
  >(() => {
    const guardado = organizationId ? logoRecordado(organizationId) : undefined;
    return guardado && organizationId
      ? { ...guardado, organizationId }
      : undefined;
  });
  useEffect(() => {
    if (!token || !organizationId) return;
    let active = true;
    // Al cambiar de farmacia, el suyo recordado (nunca el de la anterior).
    setLogo((actual) => {
      if (actual?.organizationId === organizationId) return actual;
      const guardado = logoRecordado(organizationId);
      return guardado ? { ...guardado, organizationId } : undefined;
    });
    void getTicketHeader(token, organizationId)
      .then((data) => {
        if (!active) return;
        if (memoria) memoria.encabezado ??= data;
        const nuevo = { imagen: data.logoImage, raster: data.logoRaster };
        recordarLogo(organizationId, nuevo);
        setLogo({ ...nuevo, organizationId });
      })
      .catch(() => {
        // Sin conexión queda el recordado; sin ninguno, el de siempre.
        if (active)
          setLogo(
            (actual) =>
              actual ?? {
                organizationId,
                imagen: undefined,
                raster: undefined,
              },
          );
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, revision, memoria]);
  const actual = logo?.organizationId === organizationId ? logo : undefined;
  // Con sus colores si se cargó así (SISTEMA-110); si no, el del ticket; sin
  // ninguno, el de siempre. Mientras no se sabe cuál es, ninguno.
  const src = useMemo(
    () => (actual ? (actual.imagen ?? logoPreview(actual.raster)) : undefined),
    [actual],
  );
  useEffect(() => {
    if (!src) return undefined;
    recordarFavicon(src);
    return applyOrganizationFavicon(src);
  }, [src]);
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {src ? (
        <img
          src={src}
          alt="Logo de la organización"
          className="size-full object-contain"
        />
      ) : (
        <span
          role="img"
          aria-label="Cargando el logo de la organización"
          className="size-full animate-pulse rounded-lg bg-slate-100"
        />
      )}
    </span>
  );
}
