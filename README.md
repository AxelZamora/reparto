# Reparto

PWA local (un solo usuario, sin backend) para el reparto con camioneta: stock, entregas en venta y consignación, deudas, pagos, reposición, márgenes y backup.

Angular 21 (standalone + signals, zoneless) · @angular/pwa · Dexie (IndexedDB).

## Correr

```bash
npm install
npm start            # desarrollo en http://localhost:4200 (sin service worker)
npm run build        # producción en dist/reparto/browser (con service worker)
```

Probar siempre a 360×800 (DevTools → modo dispositivo) o en un Android real.

## Publicar (HTTPS, necesario para instalarla)

**GitHub Pages (actual):** https://axelzamora.github.io/reparto/

Se publica sola: cada push a `main` dispara `.github/workflows/deploy.yml`, que compila con `--base-href /reparto/` y copia `index.html` a `404.html` (así funcionan las rutas abiertas directo).

> Si en la PC hay AdGuard u otro filtro HTTPS, modifica el `index.html` y el service worker se desactiva (no anda sin conexión). Excluir el sitio del filtrado.

**Firebase Hosting**

```bash
npm i -g firebase-tools
firebase login
firebase init hosting   # public dir: dist/reparto/browser · single-page app: Yes
npm run build && firebase deploy
```

**GitHub Pages** (si se publica en un subdirectorio):

```bash
npx ng build --base-href /reparto/
# subir dist/reparto/browser y copiar index.html como 404.html
```

En el celular: abrir la URL en Chrome → menú → **Instalar app**.

## Estructura

```
src/app/core/   db.ts (modelo Dexie) · calc.ts (reglas de negocio puras) · ops.ts (escrituras en transacción)
                backup.ts · format.ts (pesos/fechas) · live.ts (consulta Dexie → signal)
src/app/ui/     stepper −/+ · encabezado · elegir cliente · diálogos y avisos · pipes
src/app/pages/  una pantalla por archivo
```

## Decisiones sobre el spec

- **Dinero en centavos, cantidades en unidades** (enteros). Nombre, precio y costo se copian en cada entrega: cambiar un precio no toca nada de lo ya registrado.
- **Stock** = suma de movimientos (no hay stock cacheado). En `ajuste`, `cantidad` lleva signo (+ suma, − resta); en el resto, siempre positiva.
- **Ajuste de stock**: el usuario carga lo que *cuenta* en la camioneta y la app calcula la diferencia.
- **Precio por caja**: además de `precioCajaAplicado`, cada ítem guarda `cajas` y `unidadesPorCaja`, para poder recalcular el subtotal exacto después (si no, 12 sueltas y 1 caja son indistinguibles).
- **Margen**: subtotal cobrado − costo × cantidad. Sin precio de caja es igual a (precio − costo) × cantidad; con precio de caja refleja lo que se cobró de verdad.
- **Control de consignación**: vendido = tenía − se queda − me llevo. El precio es el de la **última** entrega en consignación de ese producto a ese cliente (falta FIFO; está marcado como TODO en `ops.ts`).
- **Backup**: antes de importar, la copia del estado actual se descarga (`reparto-antes-de-importar-…json`) **y** se guarda en una base aparte, con un botón “Volver a los datos de antes de importar”.
- Al iniciar se pide `navigator.storage.persist()`.
