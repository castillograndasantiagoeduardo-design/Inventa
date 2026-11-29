# GUÍA TÉCNICA DE PRUEBAS Y GUION DE EXPOSICIÓN EN VIVO — MÓDULO B2B COLOMBIA (INVENTA ERP)

> **Propósito del documento:** Servir como manual de verificación técnica extremo a extremo (UI + API + MySQL Workbench) y como guion cronometrado (3 a 5 minutos) para sustentar ante jurados o evaluadores la arquitectura **Clean Architecture + Adapter Pattern** del módulo corporativo B2B colombiano (Motor Tributario RUT, Underwriting Crediticio, Facturación Electrónica DIAN CUFE SHA-384, Eventos RADIAN y Cartera/Mora/Ley 2157).

---

## 1. Guía Paso a Paso de Pruebas Técnicas (Checklist de Verificación)

### 1.1 Arranque del entorno y carga de datos semilla

1. **Verificar base de datos MySQL 8.0 (`inventa` e `inventa_central`) y cargar semillas:**
   ```powershell
   cd Backend
   deno task seed:central
   deno task seed:dev
   deno task seed:demo
   ```
2. **Levantar Backend API REST (puerto `8017`):**
   ```powershell
   cd Backend
   deno task dev-api
   ```
3. **Levantar Frontend Next.js 16 (puerto `3000`):**
   ```powershell
   cd Frontend
   npm run dev
   ```
4. **Credenciales oficiales de prueba (definidas en `Backend/.env`):**
   - **Vendedor B2B:** `vendedor.b2b@inventa.local` / `Inventa.Demo.2026!`
   - **Admin de Sucursal:** `admin.norte@inventa.local` / `Inventa.Demo.2026!`
   - **Super Admin:** `superadmin@inventa.local` / `Inventa.Admin.2026!`
5. **NITs semilla precargados para demostración del Motor de Riesgo:**
   | NIT Semilla | Empresa Demo | Perfil Central de Riesgo | Decisión Esperada |
   | :--- | :--- | :--- | :--- |
   | `900111111-1` | Grupo Industrial Triple A Colombia S.A.S. | **Score 890 (AAA)** · `0` días mora · Gran Contribuyente | **Aprobación automática** (100% cupo · 60 días) |
   | `900222222-2` | Comercializadora Andina del Centro Ltda. | **Score 640 (BBB)** · Mora histórica leve · Rég. Ordinario | **Aprobación condicionada** (50% cupo · 30 días) |
   | `900333333-3` | Inversiones del Sur en Reestructuración S.A.S. | **Score 380 (E)** · Mora activa `> 60` días · Rég. Simple | **Rechazo Knock-out** (`$0` cupo · Solo contado) |

---

### 1.2 Checklist técnico módulo por módulo (UI vs. Base de Datos)

#### Prueba A — Validación Real de NIT (Módulo 11 DIAN) y Perfil RUT
- **Pasos en pantalla (`/vendedor-b2b`):**
  1. Clic en **`+ Nuevo cliente`** en la tarjeta *Cliente corporativo (B2B)*.
  2. En *Número NIT con Dígito de Verificación*, digitar `800197268-9` (NIT real de la DIAN con DV alterado).
  3. Observar la alerta amarilla inmediata y hacer clic en **`Usar DV DIAN: 800197268-4`**.
  4. Configurar perfil RUT: activar **Gran Contribuyente**, **Responsable de IVA**, **Régimen Ordinario** y **Tarifa ICA `11.04‰`**. Guardar.
- **Resultado visual esperado:** Insignia verde *"NIT válido según Módulo 11 DIAN (800197268-4)"* y chips fiscales en el panel del cliente.
- **Verificación en MySQL Workbench:**
  ```sql
  SELECT numero_documento, digito_verificacion, gran_contribuyente, responsable_iva, regimen_tributario, tarifa_ica_por_mil
  FROM inventa.clientes
  WHERE tipo_cliente = 'B2B'
  ORDER BY created_at DESC LIMIT 5;
  ```

#### Prueba B — Motor Tributario (IVA 0% / 5% / 19% + ReteFuente, ReteIVA y ReteICA)
- **Pasos en pantalla (`/vendedor-b2b`):**
  1. Seleccionar a **Grupo Industrial Triple A Colombia S.A.S. (`900111111-1`)** (Gran Contribuyente, ICA `11.04‰`).
  2. Agregar productos del catálogo con distintas tarifas (ej. `Leche entera` Exento `0%`, `Café molido` IVA `5%`, y unidades de `Aceite vegetal` o `Detergente` IVA `19%`) hasta superar la base mínima de `27 UVT` (`$1.344.573 COP`).
- **Resultado visual esperado:** En *Orden comercial* aparece desglosado en tiempo real:
  - `Subtotal gravable / exento` + `IVA 5%` + `IVA 19%` = **`Total factura bruto`**.
  - Bloque **Retenciones practicadas por adquirente (RUT)**: `(-) ReteFuente 2.5%`, `(-) ReteIVA 15%` (por ser Gran Contribuyente), `(-) ReteICA 11.04‰` y **`Neto efectivo a recaudar`**.
- **Verificación en MySQL Workbench (tras enviar cotización):**
  ```sql
  SELECT consecutivo, subtotal, iva, total, retefuente, reteiva, reteica, total_retenciones, neto_a_pagar
  FROM inventa.cotizaciones_b2b
  ORDER BY created_at DESC LIMIT 3;
  ```

#### Prueba C — Los 3 Escenarios de Underwriting, Habeas Data y Pagaré Electrónico OTP
- **Pasos en pantalla (`/vendedor-b2b/empresas`):**
  1. En la fila de **`Comercializadora Andina (`900222222-2`)`**, clic en **`Underwriting`**.
  2. Intentar enviar **sin** marcar Habeas Data → verificar bloqueo obligatorio Ley 1266 / Ley 1581.
  3. Marcar Habeas Data, verificar soportes (`RUT-DIAN-2026-VIGENTE.pdf` y `CCB-CERTIFICADO-EXISTENCIA-2026.pdf`), ingresar ganancia `$40.000.000` y clic en **`Ejecutar Estudio de Riesgo`**.
  4. Verificar dictamen **Aprobación Condicionada (50% cupo · 30 días)** + Matriz `40% externo / 25% interno / 25% capacidad / 10% antigüedad`.
  5. En la sección **Formalización de Pagaré Electrónico**, ingresar código OTP **`123456`** y clic en **`Firmar Pagaré y Activar Cupo`**.
  6. Repetir con **`Inversiones del Sur (`900333333-3`)`** → verificar **Rechazo Automático por Regla Knock-out** (Score `380`, mora activa `75 días > 60d`), cupo `$0`, restringido a contado.
- **Verificación en MySQL Workbench:**
  ```sql
  SELECT cliente_id, habeas_data_aceptado, habeas_data_ip, score_externo, score_ponderado_final,
         decision, cupo_otorgado, plazo_otorgado_dias, pagare_numero, pagare_estado, pagare_hash_sha256
  FROM inventa.solicitudes_credito_b2b
  ORDER BY created_at DESC;
  ```

#### Prueba D — Emisión Electrónica DIAN (CUFE SHA-384 + QR) y Eventos RADIAN (`030/032/033/034`)
- **Pasos en pantalla:**
  1. Con `admin.norte@inventa.local` en `/admin-sucursal/facturacion/cotizaciones`, otorgar **Aval** a la cotización B2B a crédito.
  2. Con `vendedor.b2b@inventa.local` en `/vendedor-b2b/cotizaciones`, clic en **`Facturar y transmitir a DIAN`**.
  3. Clic en **`Ver Representación Gráfica DIAN / RADIAN`**:
     - Verificar respuesta **`DIAN 00: Validado`**, **CUFE real de 96 caracteres hexadecimales (SHA-384)** y **Código QR SVG**.
     - Clic en **`Simular rechazo matemático DIAN (Regla FAU04)`** → observar cómo el validador rechaza un descuadre tributario sin corromper la factura válida.
     - En la consola **RADIAN**, intentar clic directo en `Emitir 032` sin `030` → verificar rechazo por prelación legal.
     - Emitir **`030`** (Acuse) → luego **`032`** (Recibo mercancía) → intentar **`034`** inmediatamente → verificar rechazo porque han pasado `0` días hábiles (`< 3 días hábiles`).
     - Emitir **`033`** (Aceptación expresa) **o** usar el botón **`+5d hábiles RADIAN (034 Tácita)`** en el Simulador → verificar insignia **`TÍTULO VALOR RADIAN`**.
- **Verificación en MySQL Workbench:**
  ```sql
  SELECT numero_documento_dian, cufe, codigo_respuesta_dian, estado_radian_actual, es_titulo_valor
  FROM inventa.facturas_electronicas_dian;

  SELECT codigo_evento, descripcion_evento, cude, es_automatico_tacito, fecha_evento
  FROM inventa.eventos_radian
  ORDER BY fecha_evento ASC;
  ```

#### Prueba E — Simulación `+35 días`, Mora sobre Capital (Cero Anatocismo), Bloqueo Día +1 y Ley 2157
- **Pasos en pantalla (`/vendedor-b2b/empresas`):**
  1. En el panel **Laboratorio Interactivo Sandbox — Simulador de Paso del Tiempo B2B**, seleccionar la factura a crédito recién emitida y hacer clic en **`Simular paso del tiempo (+35 días)`**.
  2. Verificar inmediatamente en pantalla:
     - La obligación pasa a **`35 días (31_60)`** en la barra de **Edades de Cartera**.
     - Se liquidan intereses moratorios **únicamente sobre `saldoCapital` (sin IVA)** a la tasa máxima legal de usura (`1.5 × IBC = 29.25% E.A.`).
     - El **Cupo disponible** de la empresa cae automáticamente a **`$0 (Bloqueado Día +1)`**.
  3. Hacer clic en **`Aviso Previo Ley 2157 (20d)`** → se genera la notificación formal con contador regresivo de **20 días calendario** antes de habilitar reporte en centrales.
  4. Ir a `/vendedor-b2b`, seleccionar esa misma empresa e intentar cotizar a **`Crédito corp.`** → el botón aparece bloqueado con alerta roja y el backend rechaza cualquier intento con `422 CLIENTE_BLOQUEADO_POR_MORA`.
- **Verificación en MySQL Workbench:**
  ```sql
  SELECT id_credito, monto, capital_inicial, impuestos_factura, saldo, saldo_capital,
         dias_simulados_offset, aviso_ley2157_estado, aviso_ley2157_fecha
  FROM inventa.creditos_b2b;
  ```

---

## 2. Guion en Vivo para la Exposición (Paso a Paso — 4 Minutos)

> **Preparación previa (antes de proyectar):** Tener abiertas dos pestañas en `http://localhost:3000`:
> - **Pestaña 1:** Sesión `vendedor.b2b@inventa.local` en `/vendedor-b2b`.
> - **Pestaña 2:** Sesión `admin.norte@inventa.local` en `/admin-sucursal/facturacion/cotizaciones`.

### Minuto 0:00 – 0:50 | Maestro RUT, Módulo 11 y Motor Tributario
1. **En pantalla (Pestaña 1 — `/vendedor-b2b`):** Abrir `+ Nuevo cliente`, escribir `900123456-1`, mostrar cómo detecta el error de Módulo 11 y sugiere `900123456-8`. Cerrar y seleccionar al cliente semilla **`Grupo Industrial Triple A (`900111111-1`)`**. Agregar productos con IVA `0%`, `5%` y `19%` al carrito.
2. **Qué decir en voz alta:**
   > *"En B2B colombiano la facturación no es plana: cada NIT se valida con el algoritmo Módulo 11 de la DIAN y su perfil RUT gobierna los impuestos. Como este cliente es Gran Contribuyente en Régimen Ordinario y la compra supera 27 UVT, nuestro `MotorTributarioColombia` en el dominio puro calcula IVA diferencial del 0, 5 y 19% y descuenta automáticamente ReteFuente (2.5%), ReteIVA (15%) y ReteICA territorial para mostrar el neto real de caja."*

### Minuto 0:50 – 1:55 | Underwriting Crediticio, Central de Riesgo y Pagaré OTP
1. **En pantalla (Pestaña 1 — `/vendedor-b2b/empresas`):** Clic en **`Underwriting`** sobre `Comercializadora Andina (900222222-2)`, marcar **Habeas Data**, ejecutar estudio (`Score 640` → 50% cupo, 30 días) y firmar el **Pagaré Electrónico** con OTP `123456`. Luego mostrar rápidamente el Knock-out de `900333333-3` (`Score 380`).
2. **Qué decir en voz alta:**
   > *"Diseñamos el riesgo crediticio bajo el **Patrón Adaptador**: el núcleo depende del puerto `ICentralRiesgoGateway`. Hoy corre sobre un Sandbox determinista sin requerir credenciales bancarias, registrando fecha, hora e IP de aceptación de Habeas Data (Ley 1266 y 1581), ponderando 40% historial externo, 25% comportamiento interno, 25% capacidad financiera y 10% antigüedad, aplicando reglas Knock-out automáticas y sellando el pagaré electrónico con hash SHA-256."*

### Minuto 1:55 – 3:00 | Facturación Electrónica DIAN (CUFE SHA-384) y Eventos RADIAN
1. **En pantalla:** Enviar cotización a crédito con Triple A → aprobarla en **Pestaña 2** → facturarla en `/vendedor-b2b/cotizaciones` → abrir **`Representación Gráfica DIAN / RADIAN`**. Mostrar el QR, el CUFE de 96 caracteres, emitir `030` y `032`.
2. **Qué decir en voz alta:**
   > *"Al facturar, `MockDianService` aplica las reglas de validación previa del Anexo Técnico 1.9, calcula criptográficamente el **CUFE real en SHA-384** (96 caracteres hexadecimales) y genera el QR oficial. Además implementamos la máquina de estados **RADIAN**: exigimos prelación estricta `030` Acuse de recibo, `032` Recibo de mercancía y finalmente aceptación expresa `033` o tácita `034` tras 3 días hábiles para convertir la factura en **Título Valor** negociable."*

### Minuto 3:00 – 4:15 | Simulador `+35 días`, Cero Anatocismo, Bloqueo Día +1 y Ley 2157
1. **En pantalla (`/vendedor-b2b/empresas`):** En el Laboratorio Sandbox, clic en **`+5d hábiles RADIAN (034 Tácita)`** y luego en **`Simular paso del tiempo (+35 días)`**. Mostrar el salto a la franja `31-60 días`, el interés sobre capital puro, el cupo en `$0` y abrir **`Aviso Previo Ley 2157 (20d)`**.
2. **Qué decir en voz alta:**
   > *"Para proteger el flujo de caja y cumplir la ley colombiana, al simular +35 días ocurren tres controles automáticos: primero, los intereses moratorios se liquidan a la tasa diaria equivalente al tope de usura (`1.5 × IBC`) **exclusivamente sobre el capital insoluto**, jamás sobre el IVA, evitando anatocismo ilegal; segundo, desde el día +1 de mora el cupo disponible cae automáticamente a `$0` bloqueando nuevos pedidos a crédito; y tercero, generamos la comunicación previa de 20 días calendario exigida por la Ley 2157 antes de reportar en centrales."*

---

## 3. Preguntas Difíciles de Jurados / Evaluadores y Cómo Responderlas

1. **«¿Por qué usaron un Mock y no se conectaron directamente al ambiente de habilitación de la DIAN o a Datacrédito real?»**
   > **Respuesta:** Porque conectarse a la DIAN exige un certificado de firma digital `.p12` emitido por una entidad certificadora acreditada por ONAC (persona jurídica real y resolución vigente), y Datacrédito exige contrato corporativo. Por eso aplicamos **Clean Architecture y Adapter Pattern**: toda la matemática tributaria, el algoritmo Módulo 11, el hash **SHA-384 del CUFE** y la máquina de estados RADIAN son **100% reales en el dominio**, desacoplados detrás de los puertos `IFacturacionElectronicaGateway` e `ICentralRiesgoGateway`.

2. **«¿Qué tendrían que cambiar exactamente en el código para salir a producción con un Proveedor Tecnológico real (ej. Siigo, Alegra, Carvajal)?»**
   > **Respuesta:** **Cero líneas en `@inventa/core` y cero líneas en el Frontend.** Solo se crea una clase `ProveedorTecnologicoDianAdapter implements IFacturacionElectronicaGateway` en `packages/platform` que firme el XML UBL 2.1 o consuma la API REST del proveedor, y se intercambia una sola línea en el Composition Root (`Backend/packages/composition/src/container.ts`).

3. **«¿Cómo garantizan matemáticamente y en base de datos que no cobran intereses sobre impuestos ni caen en anatocismo?»**
   > **Respuesta:** En la tabla `creditos_b2b` separamos físicamente `capital_inicial` y `saldo_capital` (subtotal antes de impuestos) de `impuestos_factura` (IVA). El servicio puro `LiquidadorMoraYUsuraColombia` calcula el interés moratorio diario únicamente sobre `saldo_capital` usando conversión exponencial exacta `(1 + i_EA)^(1/365) - 1` acotada a `1.5 × IBC`, sin capitalizar intereses previos.

4. **«¿Qué pasa si un cliente me paga la factura descontando ReteFuente y ReteIVA? ¿Queda la factura con saldo abierto eternamente?»**
   > **Respuesta:** No. En el módulo de abonos (`RegistrarAbonoCreditoUseCase` y tabla append-only `abonos_credito_b2b`), registramos separadamente el efectivo recibido (`monto_efectivo`) y las retenciones certificadas por el cliente (`retefuente_practicada`, `reteiva_practicada`, `reteica_practicada` + número de certificado). La suma de efectivo más certificados amortiza el saldo total de la cuenta por cobrar y libera el cupo sin descuadrar tesorería.

5. **«¿Cómo evitan que alguien manipule o borre un evento RADIAN o un abono en la base de datos?»**
   > **Respuesta:** Aplicamos defensa en profundidad en MySQL 8 mediante triggers de inmutabilidad (`trg_eventos_radian_bloquea_delete`, `trg_eventos_radian_bloquea_update`, `trg_abonos_credito_b2b_bloquea_update/delete` y `trg_auditoria_inmutable`), garantizando trazabilidad forense append-only idéntica a la del Kardex.

6. **«¿Por qué la aceptación tácita RADIAN (`034`) no se permite apenas se entrega la mercancía?»**
   > **Respuesta:** Porque el artículo 773 del Código de Comercio y la Resolución DIAN 000085 de 2022 establecen que el comprador dispone de **3 días hábiles** siguientes a la recepción de la mercancía (evento `032`) para reclamar o aceptar expresamente (`033`). Solo vencidos esos 3 días hábiles sin reclamo puede el emisor radicar la aceptación tácita (`034`) que convierte la factura en Título Valor ejecutivo.
