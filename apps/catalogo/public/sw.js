// Catálogo online (SISTEMA-127, de DRO-28 de la droguería): el catálogo no usa service worker. Si un navegador
// quedó con el de la gestión registrado en la dirección del catálogo (pasa si
// se sube la carpeta de la gestión al sitio del catálogo por error), al buscar
// una versión nueva encuentra este archivo: borra lo guardado, se da de baja y
// recarga las pestañas abiertas, que vuelven a mostrar el catálogo.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const claves = await caches.keys();
      await Promise.all(claves.map((clave) => caches.delete(clave)));
      await self.registration.unregister();
      const pestanas = await self.clients.matchAll({ type: "window" });
      for (const pestana of pestanas) pestana.navigate(pestana.url);
    })(),
  );
});
