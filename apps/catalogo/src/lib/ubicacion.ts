/** La ubicación del navegador (SISTEMA-173), con permiso del cliente. */

type Punto = { latitud: number; longitud: number };

/** Pide la ubicación al navegador (con permiso del cliente). */
export function pedirUbicacion(): Promise<Punto> {
  return new Promise((resolver, rechazar) => {
    if (!("geolocation" in navigator)) {
      rechazar(new Error("Este navegador no da la ubicación."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolver({
          latitud: Number(coords.latitude.toFixed(6)),
          longitud: Number(coords.longitude.toFixed(6)),
        }),
      () =>
        rechazar(
          new Error(
            "No pudimos saber tu ubicación. Escribí tu dirección o elegí la sucursal de la lista.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
