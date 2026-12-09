# Guion de exposición — Módulo B2B de Inventa

> **Objetivo:** explicar en unos 12 minutos qué es el módulo B2B y mostrar en vivo una venta B2B completa, de la empresa nueva al pago.
> **Complementos:** el detalle técnico está en [`b2b-explicado.md`](./b2b-explicado.md) y las pruebas técnicas en [`GUIA_PRUEBAS_Y_EXPOSICION_B2B.md`](../../GUIA_PRUEBAS_Y_EXPOSICION_B2B.md).

---

## 0. Preparación (antes de que llegue el público)

**Servidores** (dos terminales de PowerShell):

```powershell
cd Backend;  deno task dev-api      # http://localhost:8017
cd Frontend; npm run dev            # http://localhost:3000
```

**Revisa** que `Backend\.env` tenga `B2B_SANDBOX_SIMULADOR_ACTIVO=true` (si no, el botón "+35 días" aparece apagado).

**Abre tres pestañas del navegador en `http://localhost:3000`**. Usa una ventana de incógnito para la segunda, porque la sesión es por navegador:

| Pestaña | Usuario | Contraseña | Página inicial |
|---|---|---|---|
| 1. Vendedor | `vendedor.b2b@inventa.local` | `Inventa.Demo.2026!` | `/vendedor-b2b` |
| 2. Aprobador (incógnito) | `superadmin@inventa.local` | `Inventa.Admin.2026!` | `/admin-sucursal/facturacion/cotizaciones` |
| 3. Admin de abonos (misma sesión que la 2) | super-admin | — | `/admin-sucursal/clientes` |

> Avala con el **super-admin**: el vendedor está en *Sede Centro* y `admin.norte` es de *Sede Norte*, así que no tiene acceso a esas cotizaciones.

**Datos que conviene tener listos:**
- **Empresa para el crédito:** `900222222-6` (Comercializadora Andina, sale "condicionado").
- **Ejemplo de NIT inválido:** `900111111-1`.
- **Representante legal de ejemplo:** Laura Gómez Rincón, C.C. `52345678`, `laura@andina.co`.
- **OTP del pagaré:** cualquier número de 4 a 6 dígitos distinto de `0000` (p. ej. `482913`).
- **Para mostrar IVA 0 % y 5 %:** el catálogo demo trae todo al 19 %. Cambia antes la tarifa de dos productos o explícalo de palabra.

---

## 1. Apertura — qué es B2B (1 minuto)

**En pantalla:** pestaña 1, `/vendedor-b2b` (Terminal Comercial).

**Qué decir:**
> "En el mostrador, Inventa le vende a una persona y le cobra en el momento. Este módulo es para vender **a otras empresas**, y la gran diferencia es que una empresa compra **a crédito**: se lleva hoy la mercancía y paga a 15, 30, 45 o 60 días.
> Fiar tiene riesgo. Por eso el módulo responde cuatro preguntas: **¿a quién le fío y cuánto?**, **¿qué impuestos lleva la venta?**, **¿cómo hago legal la factura?** y **¿qué pasa si no me pagan a tiempo?**"

**Muestra con el mouse:** el catálogo con stock de la sede, la etiqueta de IVA de cada producto y el panel "Cliente corporativo" a la derecha.

---

## 2. Quién hace qué — separación de funciones (1 minuto)

**Qué decir:**
> "Hay tres roles, y está hecho a propósito para que ninguno controle todo el proceso:
> - El **vendedor** cotiza, pide el estudio de crédito, factura lo aprobado y **avisa** cuando el cliente dice que pagó.
> - El **administrador de sucursal** **avala** las cotizaciones y **confirma** los pagos.
> - El **super-admin** decide los créditos dudosos.
> Así, el vendedor, que gana por vender, no puede aprobar su propia venta, darle crédito a su cliente ni marcar una deuda como pagada."

---

## 3. Paso 1 — Registrar la empresa y validar el NIT (1 minuto)

**En pantalla:** pestaña 1 → "+ Nuevo cliente".

1. Escribe `900111111-1` en el NIT. Aparece la alerta y el botón "Usar DV DIAN: 900111111-0".
2. Señala el **Perfil fiscal**: régimen de renta, gran contribuyente, responsable de IVA, autorretenedor y agente retenedor de ICA.
3. Señala la nota: "¿La empresa necesita crédito? … abre Estudio de crédito".
4. Cierra sin guardar (vas a usar una empresa ya creada).

**Qué decir:**
> "El último dígito del NIT, el que va después del guion, se calcula con una fórmula oficial de la DIAN llamada Módulo 11. Si el vendedor se equivoca en un número, el sistema lo detecta en el momento. El perfil fiscal es importante porque define qué impuestos le cobramos y cuáles nos va a retener."

---

## 4. Paso 2 — Estudio de crédito (2 minutos)

**En pantalla:** pestaña 1 → "Mis empresas" → fila de **Comercializadora Andina** → "Estudio de crédito".

1. Muestra los datos financieros: ganancia mensual `40000000`, antigüedad `36`, plazo `30`.
2. Llena el **representante legal**: nombre, cédula `52345678`, correo y autorización firmada.
3. Marca la casilla de **Habeas Data** y pulsa "Ejecutar Estudio de Riesgo".
4. Lee el resultado: **Aprobación condicionada**, score 640, puntaje ponderado ~73, cupo **$6.600.000** a **30 días**, pagaré **pendiente de firma**.
5. Escribe el OTP y pulsa **Firmar pagaré**. Ahora sí: **cupo activo**.

**Qué decir:**
> "Para consultar el historial de una empresa en Datacrédito, su **representante legal** tiene que autorizarlo por escrito; eso es el Habeas Data. El sistema guarda quién autorizó y el documento firmado.
> Después calcula un puntaje: 40 % historial en centrales de riesgo, 25 % cómo nos ha pagado antes, 25 % cuánto gana y 10 % cuántos años tiene la empresa. Si debe más de 60 días en otra parte, se rechaza sin importar el puntaje.
> Esta empresa salió en riesgo medio, entonces le damos la mitad del cupo y a 30 días. Ojo: el cupo **no** se activa hasta que el representante firma el pagaré, que es la promesa legal de pago."

**Si te preguntan por el rechazo:** repite el estudio con `900333333-1`. Sale **knock-out**: debe 78 días en otra parte, cupo $0, solo contado.

---

## 5. Paso 3 — Cotizar con impuestos (1,5 minutos)

**En pantalla:** pestaña 1 → "Catálogo B2B".

1. En "Cliente corporativo" elige **Comercializadora Andina**. Aparecen sus etiquetas fiscales y el cupo disponible.
2. Agrega productos con "+ Cotizar ítem" y sube las cantidades hasta superar unos **$1.414.098** de subtotal.
3. Elige **Crédito corp. (30d)** y muestra el desglose: subtotal, IVA, **ReteFuente 2,5 %** y neto a pagar.
4. Pulsa **Enviar cotización a aval**.

**Qué decir:**
> "Cada producto tiene su IVA en el catálogo: 0, 5 o 19 %. La pantalla no lo puede cambiar, lo toma el servidor.
> Las **retenciones** son plata que el cliente le paga a la DIAN a nombre nuestro, como anticipo de nuestros impuestos. Por eso lo que nos gira es menos que el total de la factura. Solo aplican si la compra supera 27 UVT, unos 1,4 millones de pesos.
> Antes de guardar se revisa que el cliente no esté en mora y que el pedido quepa en su cupo."

---

## 6. Paso 4 — Aval del administrador (45 segundos)

**En pantalla:** pestaña 2 (super-admin) → `/admin-sucursal/facturacion/cotizaciones` → la cotización nueva → **Avalar**.

**Qué decir:**
> "Un jefe revisa que haya inventario y que la venta tenga sentido. El sistema vuelve a revisar el crédito, porque entre la cotización y el aval el cliente pudo atrasarse con otra factura. Si la rechaza, tiene que escribir el motivo."

---

## 7. Paso 5 — Facturar y factura electrónica (1,5 minutos)

**En pantalla:** pestaña 1 → "Mis cotizaciones" → la cotización "Avalada" → **Facturar**. Luego "Historial de facturas" → **Ver FE / RADIAN**.

**Muestra:**
- "DIAN 00: Validado **(simulado)**".
- El **CUFE** de 96 caracteres y el **código QR**.
- Subtotal, IVA, retenciones y neto.

**Qué decir:**
> "Al facturar pasan varias cosas a la vez: se descuenta el inventario, se consume el cupo del cliente y se crea la deuda en cartera, separando el valor de la mercancía del IVA.
> La factura se envía a la DIAN. Aquí la DIAN está **simulada**, porque conectarse a la real exige certificado digital y resolución de facturación. Lo que sí es real es el **CUFE**: una huella digital calculada con SHA-384 a partir de los datos de la factura; si alguien cambia un peso, la huella cambia.
> La simulación está detrás de una 'puerta' en el código: para usar la DIAN real solo se cambia esa pieza, sin tocar las reglas del negocio."

---

## 8. Paso 6 — RADIAN: la factura se vuelve título valor (1,5 minutos)

**En pantalla:** en el mismo modal, la "Máquina de Estados RADIAN".

1. Intenta **Simular 032** antes del 030: **se rechaza** por orden.
2. **Simular 030** (acuse) → **Simular 032** (recibo de mercancía).
3. Intenta **034**: se rechaza porque "han pasado 0 días hábiles".
4. Ve a "Mis empresas" → Andina → simulador → **+5d hábiles RADIAN (034 Tácita)**. Vuelve a la factura: **TÍTULO VALOR · simulado**.

**Qué decir:**
> "Una factura a crédito puede volverse un **título valor**, algo parecido a un cheque: se puede cobrar por la vía rápida o venderse a un banco. Para eso el comprador confirma que recibió la factura (030) y la mercancía (032). Después tiene **3 días hábiles** para reclamar (031) o aceptar (033).
> Si no dice nada, nosotros registramos la aceptación tácita (034). Los días hábiles se cuentan con la hora de Colombia y saltando festivos, incluidos los que se corren al lunes y Semana Santa. Estos eventos no se pueden modificar ni borrar: la base de datos lo bloquea."

---

## 9. Paso 7 — Mora, bloqueo y Ley 2157 (1,5 minutos)

**En pantalla:** "Mis empresas" → Andina → simulador → **Simular paso del tiempo (+35 días)**.

**Muestra:**
- La deuda pasa a "31–60 días de mora" en la barra de edades.
- Interés de mora sobre el capital (≈ $48.107 sobre $2.000.000).
- Cupo disponible **$0**.
- Botón **Aviso Previo Ley 2157 (20d)**.

Luego intenta una cotización nueva a crédito para Andina: **se bloquea**.

**Qué decir:**
> "Desde el **primer día** de mora el cupo del cliente queda en cero: no puede comprar más a crédito hasta ponerse al día.
> El interés de mora se calcula sobre el valor de la mercancía, no sobre el IVA, y nunca pasa la **tasa de usura**, que es el máximo legal: 1,5 veces el interés bancario corriente que publica la Superfinanciera cada mes.
> Y antes de reportarlo en Datacrédito, la **Ley 2157** obliga a avisarle y esperar 20 días."

**Al terminar:** pulsa **Restaurar hoy** para volver el reloj a la fecha real.

---

## 10. Paso 8 — Aviso de pago y abono (1 minuto)

**En pantalla:**
1. Pestaña 1 → la factura en la cartera de Andina → **Avisar pago** (monto y referencia bancaria). Queda "pendiente".
2. Pestaña 3 → `/admin-sucursal/clientes` → pestaña de **avisos de pago** → **Confirmar**. El saldo baja y el cupo se libera.

**Qué decir:**
> "El vendedor no puede dar por pagada una deuda: solo **avisa** que el cliente dice que pagó. Un administrador revisa el banco y confirma; ahí se registra el **abono**.
> Los abonos no se pueden editar ni borrar. Si hubo un error, se registra otro movimiento, como en contabilidad. Si el cliente nos retuvo impuestos, el abono directo permite registrar el efectivo y las retenciones con su certificado."

---

## 11. Cierre (30 segundos)

**Qué decir:**
> "Resumiendo el flujo: **registrar la empresa → estudiar su crédito → cotizar con impuestos → avalar → facturar electrónicamente → convertir la factura en título valor → controlar la mora → cobrar**. En cada paso alguien distinto revisa, y el crédito se valida tres veces antes de que salga la mercancía."

---

## Preguntas frecuentes del público

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué simulan la DIAN y Datacrédito? | Conectarse exige certificado digital, resolución y contratos. Las reglas (NIT, CUFE, RADIAN, mora) son reales y la conexión está detrás de un adaptador que se cambia sin tocar el resto. |
| ¿Qué pasa si el cliente paga tarde? | Desde el día 1 de mora su cupo queda en $0; se cobra interés de mora sobre el capital, con tope en la usura; y antes de reportarlo se le avisa con 20 días (Ley 2157). |
| ¿El vendedor puede darse crédito o aprobarse solo? | No. El crédito sale del estudio con pagaré firmado o del super-admin; el aval es de un administrador. |
| ¿Se pueden borrar pagos o eventos? | No. Triggers en la base de datos bloquean modificar o borrar abonos, eventos RADIAN y auditoría. |
| ¿Por qué el neto es menor que el total? | Por las retenciones: el cliente le paga esa parte a la DIAN a nombre nuestro y nos entrega un certificado. |
| ¿Qué falta para producción? | Adaptadores reales (DIAN, central de riesgo, pagaré), envío real del OTP, numeración con resolución DIAN y corregir los riesgos listados en `b2b-explicado.md` (por ejemplo, la anulación de facturas a crédito). |

---

## Plan B si algo falla en vivo

- **El botón "+35 días" está apagado:** falta `B2B_SANDBOX_SIMULADOR_ACTIVO=true` en `Backend\.env`. Reinicia el backend.
- **"No tienes acceso a la sucursal" al avalar:** estás con `admin.norte`; usa el super-admin.
- **"Cupo insuficiente" o "bloqueado por mora":** pulsa **Restaurar hoy** en el simulador, o usa una cantidad menor.
- **Andina ya tiene un estudio aprobado de una prueba anterior:** no pasa nada, se puede repetir. Queda en pendiente hasta que firmes el pagaré otra vez.
