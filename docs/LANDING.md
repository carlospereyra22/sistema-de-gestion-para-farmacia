# Landing comercial (`apps/landing`)

Sitio publico de Farmatec (nombre provisorio): presenta el producto, lleva a
"Pedi una demo" por WhatsApp y a "Ingresar" (pantalla de ingreso del sistema).
Es una app aparte del sistema: no comparte codigo de negocio ni sesion y se publica
en su **propio sitio de Netlify** (`cosmostec.com.ar`), nunca en el sitio de
produccion `sistema-de-gestion22`.

## Desarrollo

```powershell
pnpm dev:landing   # http://localhost:5174
```

Stack igual a `apps/web` (React 19, Vite 7, Tailwind 4, lucide-react, Vitest) y
la misma paleta verde/teal. Esta incluida en `pnpm lint`, `typecheck`, `test` y
`build` del monorepo.

- `src/site.ts`: nombre, direccion del sistema y **datos de contacto de ejemplo**
  (WhatsApp, email, Instagram). Reemplazarlos antes de publicar.
- `src/content.ts`: textos de beneficios, funciones, pasos y preguntas. Solo
  funciones que el sistema ya tiene; sin testimonios, clientes ni cifras inventadas.
- `src/landing.tsx`: secciones (inicio, beneficios, funciones, como empezar,
  preguntas, contacto, pie) y boton flotante de WhatsApp.

## Publicar

1. Completar los datos reales en `src/site.ts`.
2. Compilar:
   ```powershell
   pnpm --filter @gestion/landing build
   ```
   "Ingresar" lleva a `https://farmatec.cosmostec.com.ar`, que esta en `src/site.ts`
   (SISTEMA-194: se habia publicado con la direccion vieja de Netlify). En desarrollo
   va a `http://localhost:5173`. `VITE_APP_URL` sirve solo para probar contra otro
   ambiente; si cambia el dominio del sistema, cambiarlo en `src/site.ts`.
3. La entrega local se prepara en `SUBIR A PRODUCCION LANDING`. Subir esa carpeta
   con Netlify Drop al sitio que tiene el dominio `cosmostec.com.ar`. No usar el
   sitio del sistema.

## Pendiente (epic Landing page comercial en Trello)

Rediseno del login con el encabezado del sitio, pagina de Planes, legales
publicados y SEO completo (sitemap, Search Console).
