import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * Mapa del catálogo con varias sucursales (SISTEMA-173), con OpenStreetMap.
 * Se carga aparte (`lazy`): sólo lo baja quien abre la elección de entrega.
 * Muestra las sucursales y el punto del cliente, que se mueve tocando el mapa
 * o arrastrándolo.
 */

export type SucursalEnMapa = {
  id: string;
  nombre: string;
  latitud: number;
  longitud: number;
};

const CENTRO_POSADAS: L.LatLngTuple = [-27.3671, -55.8961];

const iconoSucursal = (elegida: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    html: `<span class="grid size-[30px] place-items-center rounded-full rounded-br-none rotate-45 ${elegida ? "bg-amber-500" : "bg-teal-700"} shadow-md ring-2 ring-white"><span class="-rotate-45 text-[11px] font-bold text-white">F</span></span>`,
  });

export default function MapaEntrega({
  sucursales,
  elegida,
  punto,
  onMoverPunto,
  alto = "h-64",
}: {
  sucursales: readonly SucursalEnMapa[];
  elegida?: string | null;
  punto: { latitud: number; longitud: number } | null;
  /** Sin esto el punto no se mueve (sólo se ve). */
  onMoverPunto?: (punto: { latitud: number; longitud: number }) => void;
  alto?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const mover = useRef(onMoverPunto);
  mover.current = onMoverPunto;

  useEffect(() => {
    if (!contenedor.current) return;
    const nuevo = L.map(contenedor.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView(CENTRO_POSADAS, 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(nuevo);
    nuevo.on("click", (evento: L.LeafletMouseEvent) =>
      mover.current?.({
        latitud: Number(evento.latlng.lat.toFixed(6)),
        longitud: Number(evento.latlng.lng.toFixed(6)),
      }),
    );
    capa.current = L.layerGroup().addTo(nuevo);
    mapa.current = nuevo;
    // Dentro de una hoja que se abre, el tamaño se recalcula.
    const medir = window.setTimeout(() => nuevo.invalidateSize(), 200);
    return () => {
      window.clearTimeout(medir);
      nuevo.remove();
      mapa.current = null;
    };
  }, []);

  useEffect(() => {
    const actual = mapa.current;
    const grupo = capa.current;
    if (!actual || !grupo) return;
    grupo.clearLayers();
    const limites: L.LatLngTuple[] = [];
    for (const s of sucursales) {
      const posicion: L.LatLngTuple = [s.latitud, s.longitud];
      limites.push(posicion);
      L.marker(posicion, {
        icon: iconoSucursal(s.id === elegida),
        title: s.nombre,
        keyboard: false,
      })
        .bindTooltip(s.nombre)
        .addTo(grupo);
    }
    if (punto) {
      const yo: L.LatLngTuple = [punto.latitud, punto.longitud];
      limites.push(yo);
      const marcador = L.marker(yo, {
        draggable: Boolean(mover.current),
        title: "Tu dirección",
        icon: L.divIcon({
          className: "",
          iconSize: [22, 22],
          iconAnchor: [11, 11],
          html: '<span class="block size-[22px] rounded-full border-[3px] border-white bg-blue-600 shadow-md"></span>',
        }),
      })
        .bindTooltip("Tu dirección")
        .addTo(grupo);
      marcador.on("dragend", () => {
        const { lat, lng } = marcador.getLatLng();
        mover.current?.({
          latitud: Number(lat.toFixed(6)),
          longitud: Number(lng.toFixed(6)),
        });
      });
    }
    if (punto) actual.setView([punto.latitud, punto.longitud], 15);
    else if (limites.length === 1) actual.setView(limites[0]!, 15);
    else if (limites.length > 1)
      actual.fitBounds(L.latLngBounds(limites), { padding: [32, 32] });
  }, [sucursales, elegida, punto]);

  return (
    <div
      ref={contenedor}
      role="application"
      aria-label="Mapa de las sucursales y tu dirección"
      // Leaflet usa capas altas (z-index 400+): aislado, no tapa lo demás.
      className={`${alto} isolate w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100`}
    />
  );
}
