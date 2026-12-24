# Mascotas (veterinarias)

SISTEMA-202 (24/12/2026). Módulo `MASCOTAS`, que existe sólo en el rubro Veterinaria
(`MODULO_SOLO_DE`, ver `EMPRESAS.md`). El superadmin crea la empresa eligiendo **Veterinaria** y
sale lista: categorías, textos, dibujo de Inicio y catálogo online del rubro.

## Qué se puede hacer

- **Turnos** (la primera pestaña de Mascotas en el menú): la agenda de cada sucursal, por semana y por profesional.
  Se da el turno buscando la mascota o cargándola en el momento, propone el primer lugar libre y avisa si se pisa con
  otro (se puede dar igual: una urgencia). Cada uno pasa por Sin confirmar, Confirmado, En la sala, Atendido, No vino o
  Cancelado. Recordatorio por WhatsApp. **Atender** abre la atención con lo del turno y lo deja Atendido.
- **Mascotas**: listado con buscador por mascota, dueño, teléfono o microchip,
  filtro por especie y archivadas.
- **Ficha**: datos, dueño, alergias o cuidados siempre arriba, lo próximo que le toca, último peso y
  cuánto cambió, edad e historia clínica.
- **Atenciones**: consulta, vacuna, antiparasitario, cirugía, estudio, y baño y peluquería. Con fecha, detalle,
  peso, temperatura, marca y lote, quién atendió y la **próxima fecha**.
- **Indicaciones para el dueño**: van aparte del diagnóstico; se imprimen (con lugar para firma y matrícula) o se mandan
  por WhatsApp.
- **Evolución del peso**: la curva, con dos pesos o más.
- **Imprimir** (A4 o PDF): libreta sanitaria e historia clínica.
- **Cobrar**: abre Ventas con el dueño elegido. La consulta o el baño se cobran como concepto manual
  (`SALE_MANUAL_CONCEPTS.md`).
- **Para avisar**: a quién se le pasó algo y a quién le toca en 7 o 30 días. «Avisar» abre WhatsApp con el
  mensaje armado, que se puede retocar, y anota el aviso. «Ya está» la saca de la lista.
- **Varios animales por cliente**: la ficha de cada uno muestra los otros del mismo dueño con lo que le toca, para
  pasar de uno a otro o cargar otro. Si a varios les toca algo (se les pasó hace hasta 90 días o viene en 30) y
  no se avisó, «Avisar» ofrece un solo WhatsApp por todos y los anota juntos.
- **Seguir una sola cosa**: la historia se filtra por vacunas, consultas, etc., o por las que tienen peso.
- **Ficha del cliente**: sus mascotas, para abrirlas o agregar otra.

## Lo que vende

Usa el mismo sistema de productos, stock, compras, ofertas y catálogo que los demás rubros:

- Categorías: alimentos, farmacia veterinaria, higiene, piedras, accesorios (con ropa) y juguetes.
- **Ropa, collares y camas**: con talles y colores (`TALLES_Y_COLORES.md`); los talles sugeridos son de mascota (XXS a XXL
  y 0 a 6).
- **Alimento suelto**: el sistema vende unidades enteras, así que se crea «Alimento X suelto x 1 kg» y la bolsa de 15 kg se
  vincula para abrirse en 15 (`BOX_SPLIT.md`). Al abrirla pasa el stock con su lote, vencimiento y costo.
- **Reposición** (la bolsa de todos los meses): Clientes › Seguimientos (`CUSTOMERS.md`).

## Reglas

- La mascota es de un `Customer`. Puede pasar a otro dueño con toda su historia.
- Permisos: `PARTY_READ` para ver y `PARTY_MANAGE` para cargar y cambiar, los mismos de Clientes.
- Nada se borra: la mascota se archiva y la atención se anula con motivo.
- **Cuándo se cumple una próxima fecha** (`cumplidas()`, `apps/api/src/mascotas/reglas.ts`): con una atención
  posterior que la reemplaza. Una vacuna o un antiparasitario, sólo con el mismo nombre; el control de una cirugía o
  de un estudio, también con una consulta. Se recalcula sobre toda la historia al cargar, corregir o anular, así que
  pasar las vacunas viejas de la libreta no deja avisos de más.
- Cambiar la próxima fecha borra el «ya avisado»: era por la fecha anterior.
- De una archivada o fallecida no se avisa.
- Un turno es de una sucursal y se ve sólo con acceso a ella. No se borra: se cancela. Dos del mismo profesional no se
  pisan salvo que se confirme; un candado por sucursal y día evita que dos personas den el mismo lugar. Moverlo lo deja
  otra vez sin confirmar.
- El id lo genera la pantalla: reintentar no carga dos veces. Si otra persona cambió la ficha mientras tanto, la API
  responde 409 y pide actualizar.
- Necesita conexión: Mascotas no guarda copia en la PC.

## Qué no hace

Avisos automáticos, guardar archivos de estudios, internación y herramientas de mascotas en el asistente.

## Código

- API: `apps/api/src/mascotas/`, rutas bajo `/api/v1/organizations/:org/mascotas`.
- Web: `mascotas-workspace.tsx`, `mascota-ficha.tsx`, `mascota-dialogos.tsx`, `mascotas-del-cliente.tsx`,
  `lib/mascotas.ts` y `lib/mascotas-api.ts`.
- Pruebas: `reglas.spec.ts`, `test/mascotas.integration.spec.ts`, `lib/mascotas.test.ts`, `mascotas.test.tsx`.
