// Caché de las imágenes del catálogo en nginx (SISTEMA-189).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const leer = (archivo) =>
  fs.readFileSync(path.join(__dirname, archivo), "utf8");
const mapa = leer("gestion-cache-imagenes.nginx");
const imagenes = new RegExp(/"~(\^\/\(preprod[^"]+)"/.exec(mapa)[1]);

test("sólo las imágenes públicas del catálogo se pueden guardar", () => {
  for (const base of ["/api/v1", "/preprod/api/v1"]) {
    for (const imagen of [
      "productos/1a2b/imagen",
      "banners/1a2b/imagen",
      "stickers/1a2b/imagen",
      "diseno/imagenes/1a2b",
      "logo",
    ])
      assert.match(`${base}/catalogo/farmacia/${imagen}`, imagenes);
    for (const dato of [
      "catalogo/farmacia",
      "catalogo/farmacia/productos",
      "catalogo/farmacia/productos/1a2b",
      "catalogo/farmacia/pedidos/1/comprobantes/2",
      "catalogo/farmacia/chat/archivos/1",
      "organizations/1/products/2/imagen",
      "organizations/1/catalogo-online/logo",
      "auth/login",
    ])
      assert.doesNotMatch(`${base}/${dato}`, imagenes);
  }
});

test("lo demás y los errores quedan en no-store, en los dos ambientes", () => {
  assert.match(mapa, /map \$uri \$gestion_cache \{\s+default "no-store";/);
  assert.match(mapa, /"" "no-store";/);
  for (const sitio of ["gestion-api.nginx", "gestion-preprod-api.nginx"]) {
    const texto = leer(sitio);
    const proxies = texto.match(/proxy_pass /g).length;
    assert.equal(
      texto.split("add_header Cache-Control $gestion_cache always;").length - 1,
      proxies,
      sitio,
    );
    assert.equal(
      texto.match(/proxy_hide_header Cache-Control;/g).length,
      proxies,
    );
  }
});
