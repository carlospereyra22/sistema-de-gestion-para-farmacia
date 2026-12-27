---
name: cerrar-tarea
description: Checklist para terminar una tarea en el sistema de farmacia - ejecutar format, lint, typecheck, tests y build, actualizar documentacion y dejar el trabajo listo para commit/PR. Usar antes de dar por terminado cualquier cambio de codigo.
---

# Cerrar una tarea

## 1. Verificacion

Desde la raiz, en este orden:

```powershell
$archivos = @(git diff --name-only --diff-filter=ACMR HEAD) + @(git ls-files --others --exclude-standard)
if ($archivos.Count) { pnpm exec prettier --write --ignore-unknown @archivos }
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

- **No correr `pnpm format`** (`prettier --write .`): reescribe todo el repo con
  finales de linea LF y, con `core.autocrlf=true` en Windows, git marca cientos de
  archivos como modificados sin cambios reales. Formatear solo los archivos de la
  tarea, como arriba. Si igual pasa, restaurar los que no son de la tarea con
  `git checkout -- <archivo>` y confirmar con `git status --short`.

- `pnpm test` incluye los tests de integracion de `apps/api/test/`, que necesitan
  PostgreSQL local `gestion_dev` y `apps/api/.env` con `DATABASE_URL`. Si la base no
  esta disponible, correr al menos los tests del paquete tocado y **avisar** que la
  integracion no se ejecuto:
  ```powershell
  pnpm --filter @gestion/api exec jest src
  pnpm --filter @gestion/web test
  pnpm test:thermal
  ```
- **Modo sin internet** (cualquier cambio en la web, el service worker, precargas o
  `lib/*sin-conexion*`): antes de publicar en preprod, correr la prueba en navegador
  real, que simula una PC nueva y apaga el servidor (ver `docs/OFFLINE.md`, SISTEMA-72):
  ```powershell
  $env:VITE_API_URL = "/api/v1"; pnpm --filter @gestion/web build   # desde PowerShell, no Git Bash
  node scripts/probar-sin-conexion.mjs
  ```
  Toda línea `FALLA` se arregla antes de publicar (Reportes es sólo
  con conexión y no se recorre). Probar en una PC donde ya se entró a cada pantalla no alcanza.
- **Fluidez con mucho volumen** (SISTEMA-180, pedido del usuario: "tiene que funcionar
  igual con 10 productos que con 80.000"): cualquier cambio en pantallas, `lib/`, la carga
  al entrar o consultas de la API que use una pantalla. Arma sola una base temporal con
  60.000 productos y 3.000 clientes, recorre cada pantalla del menú con y sin internet y
  escribe en los buscadores (ver `docs/RENDIMIENTO.md`):
  ```powershell
  pnpm --filter @gestion/api build
  node scripts/probar-fluidez.mjs            # --comparar: también con 10 productos
  ```
  Toda línea `MAL` se arregla antes de publicar: ninguna pantalla puede congelarse más de
  200 ms ni tardar más de 300 ms en responder a un clic o a una letra. Para ver qué la
  traba: `--perfil "Nombre de la pantalla"` (o `--perfil "*"`).
  Los cálculos sobre listas grandes también llevan su prueba de tiempo en
  `apps/web/src/lib/volumen.test.ts`.
- **Titileos y anchos** (SISTEMA-194): cualquier cambio en una pantalla. Con el entorno de
  prueba andando, que nada aparezca y se vaya ni se salga en celular:
  ```powershell
  node scripts/fluidez/entorno.mjs                                   # en otra terminal
                                                                     # --factura-real: ARCA simulada como en producción
  node scripts/probar-titileos.mjs --modo entrar --pantallas "Productos"
  node scripts/probar-titileos.mjs --modo adentro --pantallas "Productos"
  node scripts/probar-titileos.mjs --modo escribir --pantallas "Productos" # los buscadores
  node scripts/probar-titileos.mjs --modo vuelta --pantallas "Productos"  # ir a otra y volver
  node scripts/probar-titileos.mjs --modo anchos --pantallas "Productos"
  node scripts/probar-titileos.mjs --modo falla --pantallas "Productos"   # con la API caída
  node scripts/probar-titileos-catalogo.mjs --modo titileos          # catálogo público
  node scripts/probar-titileos-catalogo.mjs --modo vuelta            # ir al carrito y volver
  ```
- Tipos de `apps/web`, `apps/catalogo` y `apps/landing`: `pnpm typecheck` (`tsc -b`).
  `tsc --noEmit -p .` ahí no revisa ningún archivo: su `tsconfig.json` sólo tiene referencias.
- Lint usa `--max-warnings=0`: un warning es un error.
- TypeScript estricto, sin `any`. No silenciar errores con `// @ts-ignore` ni
  `eslint-disable` salvo justificacion.
- El aviso de tamano del bundle de Vite es conocido y no bloquea.

## 2. Documentacion

Si el cambio altera una regla o decision, actualizar en el mismo commit:

- `docs/BUSINESS_RULES.md`: reglas comerciales (fechar las nuevas: "(DD/MM/AAAA)").
- `docs/DECISIONS.md`: decisiones tecnicas o de producto.
- `docs/ARCHITECTURE.md`: infraestructura, modulos, transacciones.
- `docs/DATA_MODEL.md`: esquema.
- El documento del dominio (`docs/<TEMA>.md`) o uno nuevo si es una funcionalidad grande.

## 3. Informe final

Decir siempre:

- Que se cambio y por que.
- Que checks pasaron y cuales **no** se pudieron ejecutar (base, navegador, impresora
  fisica, ARCA, produccion).
- Que falta validar a mano (visual, hardware, datos reales).

## 4. Git

- Trabajar en una rama `feature/SISTEMA-<N>` (ver skill `git-equipo`), nunca en `main`.
- Commit solo si el usuario lo pide. Mensajes estilo convencional en espanol o ingles
  (`feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`).
- Nunca commitear `.env`, claves, dumps, `data/external-catalog/` ni `SUBIR-A-NETLIFY/`.
- Publicar en produccion (`Publicar Produccion.cmd`) solo con autorizacion explicita
  del usuario y fuera del horario de cobros. Ver `docs/PUBLICAR_PRODUCCION.md`.
