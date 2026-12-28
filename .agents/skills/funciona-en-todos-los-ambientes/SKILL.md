---
name: funciona-en-todos-los-ambientes
description: Asegurar que cada funcion del sistema ande de verdad en test (preprod) y en produccion, y no solo en la PC. Usar SIEMPRE al publicar en cualquier ambiente, al agregar o cambiar una variable de entorno, una clave, una cuenta o un servicio externo (Mercado Pago, ARCA, correo, Google, IA, mapa), al habilitar un modulo a una empresa y cuando el usuario diga que algo "no aparece", "no esta configurado" o "en localhost anda y alla no".
---

# Que todo funcione en test y en producción

Pedido del usuario (28/12/2026): "TODO tiene que funcionar allá". Pasó con Mercado
Pago: la empresa lo tenía habilitado, el servidor no tenía la aplicación cargada y se
enteró él usando la pantalla. El código estaba bien, las pruebas pasaban y el servidor
respondía: lo que faltaba era configuración, y nadie la había mirado.

## Regla

**Una función está terminada cuando anda en test y en producción, o cuando se le dijo al
usuario, con nombre, qué falta para que ande y quién lo tiene que hacer.** "El servidor
responde" y "las pruebas pasan" no alcanzan.

## El control

```bash
node deploy/ambientes/comprobar.cjs test
node deploy/ambientes/comprobar.cjs produccion
```

Sólo lee, no necesita autorización y tarda menos de un minuto.

| Dice    | Qué es                                  | Qué hacer                                           |
| ------- | --------------------------------------- | --------------------------------------------------- |
| `OK`    | Se probó y anda                         | Nada                                                |
| `FALTA` | Una cuenta de afuera que nunca se cargó | Decírselo al usuario con los pasos para conseguirla |
| `FALLA` | Tenía que andar y no anda               | Arreglarlo antes de dar nada por terminado          |

Un proveedor de IA saturado (429) no es una falla si otro contesta.

## Al publicar

1. Antes: correrlo en el ambiente de destino, para saber de dónde se parte.
2. Los publicadores lo corren solos al final. Leer el resultado, no sólo el "LISTA".
3. En producción, repetirlo después de subir las webs a Netlify.
4. En el informe al usuario, siempre: qué anda, qué falta cargar y qué no se probó.
5. Entrar a las pantallas que cambiaron en el sitio publicado, no sólo en la PC.

## Al agregar algo que depende de afuera

Variable, clave, cuenta, permiso de la base o servicio de internet:

1. Sumarlo a `FUNCIONES` en `deploy/ambientes/sonda.cjs`: para qué función es, si es
   imprescindible y cómo se consigue. Si no, `sonda.test.cjs` falla.
2. Sumar en `COMPROBAR` una prueba de que **anda**, no de que la variable existe: que la
   clave entre, que la base tenga datos, que el servicio conteste.
3. Escribir en el documento del tema los pasos para conseguirlo.
4. Cargarlo en test con `scripts/sincronizar-entorno.ps1` y probarlo. En producción, con
   autorización del usuario y con **cuentas propias** (nunca las de test).
5. La pantalla, sin eso, tiene que decir qué falta y no ofrecer un botón que no anda.

## Lo que en la PC no se nota

En test y en producción hay cosas en el medio que en la PC no están:

- **nginx** corta los archivos grandes: su tope tiene que superar al de `main.ts`
  (`deploy/docker/tope-de-archivos.sh`).
- **Netlify** corta cada pedido a los 26 segundos: lo que tarda más contesta antes o sigue
  en el worker.
- Hay **dos copias de la API** y un worker: nada que importe queda sólo en la memoria.
- El servidor está en **hora UTC**: correr las pruebas de fechas también con `TZ=UTC`.
- La base rechaza operaciones que chocan: probar **dos a la vez**, no sólo de a una.
- Internet real se corta y tarda: probar con demora y con la respuesta perdida.

## Al habilitar un módulo a una empresa

El interruptor del panel no alcanza: correr el control en ese ambiente y mirar que la
función del módulo esté en `OK`.

## Nunca

- **Mostrar valores.** Ni con `env`, ni con `cat` de un `.env`, ni "tapando" por nombre:
  las claves de acá se llaman `..._CLAVE` y un filtro por `KEY|SECRET|TOKEN` las deja a la
  vista (pasó el 28/12/2026). Listar sólo nombres: `cut -d= -f1`. Los comentarios de esos
  archivos también pueden tener claves.
- Cruzar ambientes: **producción factura de verdad** (`FISCAL_PRODUCTION_ISSUANCE=enabled`,
  sin `FISCAL_LOCAL_TESTING`) y test siempre de prueba. El control lo mira.
- Decir "anda todo" con un `FALTA` sin contar.
