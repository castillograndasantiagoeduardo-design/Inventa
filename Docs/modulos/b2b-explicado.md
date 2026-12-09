# Módulo B2B de Inventa, explicado

> **Para quién es:** alguien que sabe programar pero no sabe de contabilidad ni de crédito.
> **Qué describe:** el código de la rama `feature/vendedor-b2b-vistas-y-logica` al 9 de diciembre de 2026 (commit `c62521b`, 56 commits por encima de `main`, sin cambios de código pendientes).
> **Convenciones:** cada afirmación cita `archivo › función`. Las rutas parten de la raíz del repo. Abreviaturas: `core/` = `Backend/packages/core/src/modules/facturacion/`, `db/` = `Backend/packages/database/src/`, `api/` = `Backend/apps/api/src/`, `contracts/` = `Shared/contracts/src/facturacion/`, `front/` = `Frontend/src/features/vendedor-b2b/`.
> **⚠️ Verificar con contador** marca reglas tributarias o legales que el código aplica pero que este documento no puede garantizar como correctas.

---

## a) Qué es B2B y en qué se diferencia del mostrador

**B2B** (*business to business*) es vender a otra empresa, no a una persona. En Inventa se diferencia de la venta de mostrador (POS) en cinco cosas:

| | Mostrador (POS, B2C) | B2B |
|---|---|---|
| Cliente | Persona o "Consumidor final" (`tipoCliente = 'B2C'`) | Empresa con NIT (`tipoCliente = 'B2B'`), dirección y teléfono obligatorios (`core/application/use-cases/RegistrarClienteUseCase.ts › execute`, error `DatosClienteB2BIncompletosError`) |
| Cómo se paga | En el momento | Puede pagar **a crédito** (15–60 días) con un cupo aprobado (`contracts/cliente.schema.ts › PLAZOS_CREDITO_DIAS`) |
| Turno de caja | Obligatorio para quien tiene `facturacion:abrir-turno` | No se exige (`core/application/use-cases/CrearFacturaUseCase.ts › execute`, comentario "En venta B2B … NO se exige turno de caja") |
| Proceso | Se factura directo | Cotización → aval de un administrador → factura (`core/application/use-cases/FacturarCotizacionB2BUseCase.ts › execute` exige estado `aprobada`) |
| Impuestos | IVA fijo en 0 (`core/domain/entities/Factura.ts › calcularTotales`; decisión abierta) | IVA 0/5/19 por producto + retenciones estimadas (`contracts/motor-tributario-colombia.ts › calcularDesgloseTributarioColombia`) |

Además, la factura B2B se emite como **factura electrónica DIAN simulada** con CUFE y QR, y puede llegar a ser **título valor** mediante eventos RADIAN (`core/application/use-cases/EmitirFacturaElectronicaDianUseCase.ts`, `core/domain/services/MaquinaEstadosRadian.ts`).

---

## b) Roles y permisos

Los permisos por rol están en `Backend/packages/database/src/seeds/autenticacion.seed.ts › ASIGNACIONES`, y los permisos por ruta en `api/routes/facturacion.routes.ts › createFacturacionRoutes` (todas bajo `/ventas`). El **super-admin tiene todos los permisos** (`ASIGNACIONES['super-admin'] = PERMISOS.map(...)`).

| Permiso | Para qué sirve | cajero | vendedor-b2b | admin-sucursal | super-admin |
|---|---|:-:|:-:|:-:|:-:|
| `facturacion:consultar` | Ver clientes, cartera, cotizaciones, facturas, DIAN. **También** registrar eventos RADIAN, simulador y aviso Ley 2157 (ver Riesgos) | ✅ | ✅ | ✅ | ✅ |
| `facturacion:gestionar-clientes` | Crear/editar clientes, estudio de crédito, firmar pagaré | ✅ | ✅ | ✅ | ✅ |
| `facturacion:cotizar-b2b` | Crear cotizaciones | ❌ | ✅ | ✅ | ✅ |
| `facturacion:avalar-cotizacion-b2b` | Avalar/rechazar cotizaciones y cambiar estado del pedido | ❌ | ❌ | ✅ | ✅ |
| `facturacion:vender-b2b` | Facturar una cotización avalada | ✅ | ✅ | ✅ | ✅ |
| `facturacion:facturar` | Facturar directo (`POST /ventas/facturas` y `/ventas/facturas/b2b`) | ✅ | ❌ | ✅ | ✅ |
| `facturacion:aprobar-credito-b2b` | Aprobar/rechazar crédito y ver la bandeja de pendientes | ❌ | ❌ | ❌ | ✅ |
| `facturacion:avisar-pago-credito` | Reportar "el cliente dice que pagó" | ❌ | ✅ | ❌ | ✅ |
| `facturacion:registrar-abono-credito` | Registrar abonos y confirmar/rechazar avisos de pago | ❌ | ❌ | ✅ | ✅ |
| `facturacion:anular` | Anular factura | ❌ | ❌ | ✅ | ✅ |

**Por qué está separado (separación de funciones):** el que vende tiene incentivo para vender más (comisión), por eso:

- **El vendedor no puede autorizar su propio pedido**, porque el aval es de otro rol (`AvalarCotizacionB2BUseCase`).
- **No puede darle crédito a su cliente**, porque eso es solo `aprobar-credito-b2b` (super-admin) o el resultado automático del estudio de crédito con pagaré firmado.
- **No puede marcar una deuda como pagada**: solo *avisa*, y un admin confirma (`AvisarPagoCreditoUseCase` crea el aviso en `pendiente`; `ResolverAvisoPagoUseCase` lo confirma).

**Alcance por sede:** avalar, facturar y cambiar el estado del pedido verifican que el usuario tenga acceso a la sucursal de la cotización (`ResolverAlcanceSucursalUseCase`, error `SucursalFueraDeAlcanceError` → 403). En los datos demo, `admin.norte` no puede avalar cotizaciones de *Sede Centro* (lo comprobé en la prueba manual).

---

## c) Flujo completo, paso a paso

### Paso 1 — Registro del cliente

- **Quién:** vendedor-b2b (también cajero o admin).
- **Pantalla:** `/vendedor-b2b` → botón "+ Nuevo cliente" (`front/components/terminal/NuevoClienteB2BModal.tsx`). También `/admin-sucursal/clientes` (`CreateClientModal.tsx`) y el POS (`PosClienteModal.tsx`).
- **Endpoint:** `POST /ventas/clientes` (`facturacion:gestionar-clientes`).
- **Caso de uso:** `core/application/use-cases/RegistrarClienteUseCase.ts › execute`.
- **Tablas:** `clientes` (INSERT), `alertas_admin` (si se declaró ganancia), `logs_auditoria`.
- **Validaciones:**
  - Formato con Zod (`contracts/cliente.schema.ts › crearClienteSchema`): tipo de documento `CC` o `NIT`; dirección y teléfono obligatorios si es B2B.
  - NIT con Módulo 11 si trae guion o `validarDvEstricto` (`ValidadorNitDian.validarDocumentoClienteB2B`).
  - Si se envía `gananciaNetaMensual`, calcula un **cupo sugerido preliminar** con `EvaluadorCreditoB2B.evaluar`, deja `estado_credito = 'pendiente_aprobacion'` y crea una alerta para el super-admin. El crédito **no** se activa.
- **Errores:** 400 por validación, `NIT_DV_INVALIDO`, `CLIENTE_B2B_DATOS_INCOMPLETOS` (422), documento duplicado (`uq_clientes_documento`).

### Paso 2 — Perfil fiscal (RUT)

Se captura en el mismo formulario. Los campos son régimen de renta (`ordinario`/`simple`), responsable de IVA, gran contribuyente, autorretenedor, agente retenedor de ICA y CIIU (`contracts/cliente.schema.ts › crearClienteSchema`; columnas en `db/schema/facturacion.schema.ts › clientes`). Se pueden editar con `PUT /ventas/clientes/:id` (`ActualizarClienteUseCase.execute`). Su efecto en los impuestos está en la sección g.

### Paso 3 — Estudio de crédito (Underwriting)

- **Quién:** vendedor-b2b, con los datos del **representante legal** del cliente.
- **Pantalla:** `/vendedor-b2b/empresas` (botón "Estudio de crédito"), `/vendedor-b2b/empresas/[id]` o desde la terminal (`front/components/riesgo/UnderwritingSolicitudModal.tsx`).
- **Endpoint:** `POST /ventas/clientes/:id/underwriting` (`gestionar-clientes`).
- **Caso de uso:** `core/application/use-cases/EvaluarUnderwritingCreditoB2BUseCase.ts › execute`.
- **Qué hace, en orden:**
  1. Exige `habeasDataAceptado = true` y los datos del representante legal: nombre, **cédula de 5 a 12 dígitos**, correo y referencia de la autorización firmada. Si falta algo devuelve `HabeasDataRequeridoError`.
  2. Exige referencias de RUT y Cámara de Comercio de al menos 4 caracteres (`SoportesCreditoIncompletosError`).
  3. El cliente debe ser B2B y su NIT válido.
  4. Calcula el comportamiento interno: créditos pagados, créditos en mora y mora máxima (`carteraRepository.listarCreditosPorCliente`).
  5. Consulta la **central de riesgo** a través del puerto `ICentralRiesgoGateway`. En la demo es `Backend/packages/platform/src/riesgo/mock-central-riesgo.adapter.ts › consultarHistorialCrediticio`.
  6. Corre el **motor de scoring** (`core/domain/services/MotorScoringUnderwritingB2B.ts › evaluar`, sección f).
  7. Si se otorga cupo, genera un **pagaré** en estado `pendiente_firma` (puerto `IPagareElectronicoGateway`, mock `mock-pagare-electronico.adapter.ts`).
  8. Guarda la solicitud y pone al cliente en `pendiente_aprobacion` (`clienteRepository.solicitarCredito`). Si hubo *knock-out*, lo pone en `rechazado`.
- **Tablas:** `solicitudes_credito_b2b` (INSERT), `clientes`, `logs_auditoria`.
- **Importante:** en este paso el cupo **nunca** queda activo (`creditoOperativoInmediato = false`).

### Paso 4 — Firma del pagaré y aprobación del cupo

- **Firma:** `POST /ventas/solicitudes-credito/:id/firmar-pagare` → `FirmarPagareElectronicoUseCase.execute`.
  - La cédula del firmante debe ser solo dígitos y coincidir con el representante de la solicitud (`PagareElectronicoInvalidoError`).
  - El OTP lo valida el gateway; el mock acepta 4 a 6 dígitos distintos de `0000`.
  - Guarda un hash SHA-256 de la firma.
  - Si la decisión era `aprobado_automatico` o `aprobado_condicionado`, **activa el cupo** (`clienteRepository.decidirCredito` con `estado_credito = 'aprobado'`).
- **Zona gris (`pendiente_superadmin`):** firmar no activa el cupo. El super-admin decide en `/dashboard/alertas` (`front/../administracion/components/alertas/CreditosB2BPendientesPanel.tsx`) → `PUT /ventas/clientes/:id/credito` → `DecidirCreditoClienteB2BUseCase.execute`. Para aprobar exige:
  - que exista una solicitud;
  - que no haya sido `rechazado_knockout`;
  - que el pagaré esté `firmado`;
  - que el cupo no supere `cupoBaseCapacidad`.

  Si algo falla devuelve `DecisionCreditoInvalidaError` (422).
- **Tablas:** `solicitudes_credito_b2b` (firma), `clientes` (cupo, plazo, estado), `logs_auditoria`.

### Paso 5 — Cotización

- **Quién:** vendedor-b2b. **Pantalla:** `/vendedor-b2b` (catálogo + `CotizacionPanel.tsx`; vista previa de impuestos con `front/types/vendedorB2b.types.ts › calcularDesgloseTributarioPreview`).
- **Endpoint:** `POST /ventas/cotizaciones-b2b` (`cotizar-b2b`) → `CrearCotizacionB2BUseCase.execute`.
- **Validaciones:**
  - Al menos un ítem; el operador debe tener sede (`OperadorSinSucursalError`); el cliente debe ser B2B.
  - **La tarifa de IVA sale del catálogo** (`productoRepository.findById`); si el producto no existe devuelve `ProductoNoEncontradoError`.
  - Si es a crédito, llama a `verificarCreditoDisponibleB2B` (`core/application/services/VerificadorCreditoB2B.ts`), que revisa mora ≥ 1 día, crédito habilitado y cupo ≥ total.
  - Vigencia de 1 a 30 días (por defecto 7).
- **Tablas:** `cotizaciones_b2b` (estado `pendiente_aval`), `cotizacion_b2b_items`, `alertas_admin`, `logs_auditoria`. **No mueve inventario.**
- **Errores:** `CLIENTE_BLOQUEADO_POR_MORA`, `CREDITO_NO_HABILITADO`, `CUPO_CREDITO_INSUFICIENTE` (422).

### Paso 6 — Aval

- **Quién:** admin-sucursal de esa sede (o super-admin). **Pantalla:** `/admin-sucursal/facturacion/cotizaciones` (`BranchCotizacionesB2BPanel.tsx`).
- **Endpoint:** `PUT /ventas/cotizaciones-b2b/:id/avalar` o `/rechazar` (`avalar-cotizacion-b2b`) → `AvalarCotizacionB2BUseCase.execute`.
- **Validaciones:**
  - Estado `pendiente_aval`; no vencida (`CotizacionVencidaError`).
  - Stock suficiente en bodega (`CotizacionStockInsuficienteParaAvalError`).
  - **Revalida el crédito** si es a crédito.
  - El rechazo exige un motivo de al menos 5 caracteres.
- **Tablas:** `cotizaciones_b2b` (→ `aprobada` o `rechazada`), `logs_auditoria`.

### Paso 7 — Facturación (+ factura electrónica)

- **Quién:** vendedor-b2b. **Pantalla:** `/vendedor-b2b/cotizaciones`.
- **Endpoint:** `POST /ventas/cotizaciones-b2b/:id/facturar` (`vender-b2b`) → `FacturarCotizacionB2BUseCase.execute`, que delega en `CrearFacturaUseCase.execute`.
- **Qué hace:**
  1. Exige que la cotización esté `aprobada`, sin factura previa y no vencida.
  2. Recalcula impuestos con el catálogo **vigente**. Si el total ya no coincide, devuelve `CotizacionEstadoInvalidoError` ("Genera una cotización nueva").
  3. Revalida el crédito.
  4. Guarda la factura. Los triggers MySQL validan stock y descuentan el Kardex (`trg_factura_items_check_stock`, `trg_factura_items_genera_salida`, `trg_factura_pagos_check_total`, `trg_factura_pagos_check_credito` en `Docs/database/INVENTA_FULL_BD.sql`).
  5. Suma el monto a `cupo_credito_utilizado` (`registrarConsumoCredito`).
  6. Crea la obligación en `creditos_b2b`, separando capital (subtotal) e impuestos (IVA), con `tasa_ibc_ea_referencia` = IBC configurado (`db/repositories/facturacion/drizzle-cartera.repository.ts › registrarCreditoFactura`).
  7. Pasa la cotización a `facturada` y el pedido a `en_proceso`.
  8. Emite la factura electrónica: CUFE SHA-384 y QR (`EmitirFacturaElectronicaDianUseCase`, mock `Backend/packages/platform/src/dian/mock-dian.service.ts`).
- **Tablas:** `facturas`, `factura_items`, `factura_pagos`, `movimientos_inventario` (por trigger), `clientes`, `creditos_b2b`, `cotizaciones_b2b`, `facturas_electronicas_dian`, `logs_auditoria`.

### Paso 8 — Pedido

`PUT /ventas/cotizaciones-b2b/:id/estado-pedido` (`avalar-cotizacion-b2b`) → `ActualizarEstadoPedidoB2BUseCase.execute`, con las transiciones de `TRANSICIONES_PERMITIDAS`. **No hay pantalla en el frontend que llame este endpoint** (búsqueda de `estado-pedido` en `Frontend/src` sin resultados).

### Paso 9 — Cartera

- **Pantallas:** `/vendedor-b2b/empresas` (pestañas Empresas / Cartera / Mora) y `/vendedor-b2b/empresas/[id]`, con edades de cartera (`front/components/cartera/EdadesCarteraBar.tsx`) y simulador de demo.
- **Endpoints:** `GET /ventas/cartera-b2b`, `/mora-b2b`, `/empresas-b2b/:id`.
- **Estado de la deuda:** "en mora" **no se guarda**; se calcula comparando la fecha de vencimiento con hoy (`core/domain/entities/CreditoB2B.ts › estadoDerivado`, `diasMora`).
- **Interés de mora:** `LiquidadorMoraYUsuraColombia.liquidarObligacion` (sección f2).
- **Ley 2157:** `POST /ventas/creditos-b2b/:id/aviso-ley2157` → `EnviarAvisoPrevioLey2157UseCase` (solo procede con mora > 0; el reporte queda habilitado tras 20 días calendario).

### Paso 10 — Aviso de pago

- **Quién:** vendedor-b2b. **Pantalla:** `AvisarPagoModal.tsx` en la cartera.
- **Endpoint:** `POST /ventas/creditos-b2b/:id/avisar-pago` (`avisar-pago-credito`) → `AvisarPagoCreditoUseCase.execute`.
- **Validaciones:** crédito existente y no pagado; monto > 0 y ≤ saldo (`MontoSuperaSaldoError`); referencia de al menos 3 caracteres; no se repite una referencia pendiente (`AvisoDuplicadoPendienteError`).
- **Tablas:** `avisos_pago_credito_b2b` (estado `pendiente`). **No toca saldos.**

### Paso 11 — Abono

- **Quién:** admin-sucursal. **Pantalla:** `/admin-sucursal/clientes` → pestaña de avisos (`AvisosPagoTab.tsx`) o abono directo (`AbonoCreditoDirectoModal.tsx`).
- **Confirmar aviso:** `PUT /ventas/avisos-pago/:id/resolver` → `ResolverAvisoPagoUseCase.execute`.
  - Si confirma, registra el abono por el monto del aviso.
  - Si rechaza, exige un motivo de al menos 5 caracteres.
- **Abono directo:** `POST /ventas/creditos-b2b/:id/abonos` → `RegistrarAbonoCreditoUseCase.execute`.
  - Acepta efectivo + ReteFuente/ReteIVA/ReteICA practicadas + número de certificado.
  - **Primero cubre intereses de mora y luego capital.**
- **Repositorio:** `drizzle-cartera.repository.ts › registrarAbonoAtomico` hace en una transacción: inserta el abono, baja `saldo` y `saldo_capital`, marca `pagado` si llega a 0 y libera `cupo_credito_utilizado`.
- **Tablas:** `abonos_credito_b2b`, `creditos_b2b`, `clientes`, `avisos_pago_credito_b2b`, `logs_auditoria`.

---

## d) Diagramas de estados

**Crédito del cliente** (`clientes.estado_credito`; `contracts/cliente.schema.ts › ESTADOS_CREDITO_CLIENTE`)

```mermaid
stateDiagram-v2
    [*] --> sin_solicitud
    sin_solicitud --> pendiente_aprobacion: Registro con ganancia declarada\no estudio de crédito
    pendiente_aprobacion --> rechazado: Estudio con knock-out\no Super Admin rechaza
    pendiente_aprobacion --> aprobado: Pagaré firmado (aprobación automática/condicionada)\no Super Admin aprueba (con pagaré firmado)
    aprobado --> pendiente_aprobacion: Nuevo estudio de crédito ⚠️
    rechazado --> pendiente_aprobacion: Nuevo estudio de crédito
    aprobado --> aprobado: Admin suspende/reactiva credito_habilitado
```

**Cotización** (`cotizaciones_b2b.estado`)

```mermaid
stateDiagram-v2
    [*] --> pendiente_aval: CrearCotizacionB2B
    pendiente_aval --> aprobada: Avalar
    pendiente_aval --> rechazada: Rechazar (motivo ≥ 5)
    aprobada --> facturada: FacturarCotizacionB2B
    note right of aprobada: "vencida" se calcula con valida_hasta\n(estaVencida); no hay proceso que la persista.\n"borrador" existe en el enum pero no se usa.
```

**Pedido** (`cotizaciones_b2b.estado_pedido`; `ActualizarEstadoPedidoB2BUseCase › TRANSICIONES_PERMITIDAS`)

```mermaid
stateDiagram-v2
    [*] --> en_proceso: Al facturar
    en_proceso --> despachado
    en_proceso --> entregado
    en_proceso --> cancelado
    despachado --> entregado
    entregado --> [*]
    cancelado --> [*]
```

**Crédito por factura** (`creditos_b2b`; persistido `vigente`/`pagado`, `en_mora` derivado en `CreditoB2B.estadoDerivado`)

```mermaid
stateDiagram-v2
    [*] --> vigente: Factura a crédito
    vigente --> en_mora: hoy > fecha_vencimiento y saldo > 0 (calculado)
    en_mora --> vigente: (solo si cambia la fecha de referencia, p. ej. simulador restaurado)
    vigente --> pagado: Abonos dejan saldo en 0
    en_mora --> pagado: Abonos dejan saldo en 0
    state en_mora {
        [*] --> d1_30
        d1_30 --> d31_60
        d31_60 --> d61_90
        d61_90 --> mas_90
    }
```

**Aviso de pago** (`avisos_pago_credito_b2b.estado`)

```mermaid
stateDiagram-v2
    [*] --> pendiente: Vendedor avisa
    pendiente --> confirmado: Admin confirma → se crea el abono
    pendiente --> rechazado: Admin rechaza (motivo ≥ 5)
```

---

## e) Diagrama de secuencia del flujo principal

```mermaid
sequenceDiagram
    actor V as Vendedor B2B
    actor A as Admin sucursal
    participant API as API /ventas
    participant UC as Casos de uso (core)
    participant DB as MySQL
    V->>API: POST /cotizaciones-b2b
    API->>UC: CrearCotizacionB2B
    UC->>DB: SELECT productos (tarifa IVA), creditos_b2b (mora)
    UC->>DB: INSERT cotizaciones_b2b (pendiente_aval) + items + alerta
    A->>API: PUT /cotizaciones-b2b/:id/avalar
    API->>UC: AvalarCotizacionB2B (stock + revalida crédito)
    UC->>DB: UPDATE cotizaciones_b2b → aprobada
    V->>API: POST /cotizaciones-b2b/:id/facturar
    API->>UC: FacturarCotizacionB2B → CrearFactura
    UC->>DB: INSERT facturas/items/pagos (triggers: stock, Kardex, crédito)
    UC->>DB: UPDATE clientes.cupo_credito_utilizado
    UC->>DB: INSERT creditos_b2b (capital, impuestos, IBC)
    UC->>DB: UPDATE cotizaciones_b2b → facturada / en_proceso
    UC->>UC: EmitirFacturaElectronicaDian (CUFE SHA-384)
    UC->>DB: INSERT facturas_electronicas_dian
    API-->>V: factura + documento DIAN
```

---

## f) Los motores de crédito

Hay **dos** motores.

### f1) `EvaluadorCreditoB2B` (cupo por capacidad)

Archivo: `core/domain/services/EvaluadorCreditoB2B.ts › evaluar`. Se usa en el registro del cliente (cupo preliminar), en `POST /clientes/simular-credito` y como **base de capacidad** del scoring.

```
cupoBase    = gananciaNetaMensual × factorAntigüedad × factorPlazo
cupo        = redondeo hacia abajo a múltiplos de $100.000, máximo $50.000.000 (tope de política)
viable      = ganancia ≥ $2.000.000  y  cupo ≥ $500.000
```

| Antigüedad | factor | | Plazo | factor |
|---|---|---|---|---|
| sin dato | 0,20 | | 15 días | 1,00 |
| < 12 meses | 0,15 | | 30 días | 0,95 |
| 12–35 meses | 0,25 | | 45 días | 0,85 |
| ≥ 36 meses | 0,35 | | 60 días | 0,75 |

**Riesgo** (`clasificarRiesgo`):
- `alto` si no es viable, si la antigüedad es < 12 meses o si el plazo es ≥ 60 días.
- `bajo` si la antigüedad es ≥ 36 meses, el plazo ≤ 30 días y la ganancia ≥ $10.000.000.
- `medio` en cualquier otro caso.

**Ejemplos resueltos:**

1. **Viable, riesgo bajo:** ganancia $20.000.000, 48 meses, 30 días → 20.000.000 × 0,35 × 0,95 = 6.650.000 → **cupo $6.600.000**. Cumple antigüedad ≥ 36, plazo ≤ 30 y ganancia ≥ 10M → **bajo**.
2. **Viable, riesgo medio:** ganancia $8.000.000, 24 meses, 45 días → 8.000.000 × 0,25 × 0,85 = 1.700.000 → **cupo $1.700.000**. Antigüedad 24 (no < 12, no ≥ 36) y plazo 45 (< 60) → **medio**.
3. **No viable:** ganancia $3.000.000, 6 meses, 60 días → 3.000.000 × 0,15 × 0,75 = 337.500 → 300.000 < 500.000 → **cupo $0**, riesgo **alto**. Recomienda operar de contado.

### f2) `MotorScoringUnderwritingB2B` (estudio de crédito)

Archivo: `core/domain/services/MotorScoringUnderwritingB2B.ts › evaluar`.

1. **Capacidad:** cupo de `EvaluadorCreditoB2B` con **plazo fijo de 30 días**, limitado por `cupoSolicitado`.
2. **Puntajes de 0 a 100 y peso de cada uno:**
   - Historial externo (40%): `(score − 300) / 650 × 100`.
   - Interno (25%): base 75; +5 por cada crédito pagado (máximo +25); 0 si tiene mora activa; −15 si tuvo mora de 1–30 días; −35 si tuvo más de 30.
   - Capacidad (25%): ganancia ≥ 30M → 98; ≥ 15M → 88; ≥ 8M → 75; ≥ 4M → 62; ≥ 2M → 50; menos → 20.
   - Antigüedad (10%): ≥ 60 meses → 100; ≥ 36 → 90; ≥ 12 → 70; menos → 35.
3. **Knock-out**, que rechaza sin importar el puntaje:
   - mora activa externa > 60 días o reporte negativo;
   - score < 450;
   - mora activa dentro de Inventa;
   - capacidad < $500.000.
4. **Decisión:**
   - `aprobado_automatico`: score ≥ 800, sin mora y ponderado ≥ 75 → 100% del cupo, 60 días.
   - `aprobado_condicionado`: score ≥ 550 y ponderado ≥ 50 → 50% del cupo (mínimo $500.000), 30 días.
   - En otro caso, `pendiente_superadmin`: 35% del cupo, 15 días.

**Ejemplo real (Comercializadora Andina, 900222222-6, prueba del 9 de diciembre):**
- Datos: ganancia $40M, 36 meses, cupo solicitado $20M.
- Capacidad: 40M × 0,35 × 0,95 = $13.300.000.
- Puntajes:
  - externo (640 − 300) / 650 = 52,31 → **20,92**;
  - interno 75 → **18,75**;
  - capacidad 98 → **24,50**;
  - antigüedad 90 → **9,00**.
- Total **73,17**. Decisión: condicionado → 50% de 13,3M = $6.650.000 → **$6.600.000 a 30 días**.

### f3) Mora (`core/domain/services/LiquidadorMoraYUsuraColombia.ts › liquidarObligacion`)

```
tasa de usura E.A. = 1,5 × IBC   (IBC configurable, B2B_IBC_EA_PCT; por defecto 19 %)
tasa diaria        = (1 + usura)^(1/365) − 1
interés de mora    = saldo de capital × tasa diaria × días de mora     (interés simple, sin capitalizar)
```

- Como no hay tasa pactada (`tasaPactadaEaPct` nunca se envía), siempre se cobra **la usura máxima**. ⚠️ Verificar con contador.
- No cobrar mora sobre el IVA es una política de la empresa, no una norma. ⚠️ Verificar con contador.
- Desde el día 1 de mora, el cupo efectivo es $0 (`calcularCupoDisponibleConBloqueoMora`).

---

## g) La parte tributaria

Una sola función calcula todo, tanto para el backend como para la vista previa: `contracts/motor-tributario-colombia.ts › calcularDesgloseTributarioColombia`.

**Tarifas que están en el código** (`REGLAS_RETENCION_COLOMBIA` y `PARAMETROS_FISCALES_DEFAULT`/`.env`):

| Concepto | Valor en el código | Sobre qué base |
|---|---|---|
| IVA | 0 %, 5 % o 19 % según el producto (`productos.tarifa_iva`) | Subtotal de la línea |
| Base mínima de retenciones | 27 UVT × $52.374 = **$1.414.098** | Subtotal antes de IVA |
| ReteFuente | **2,5 %** | Subtotal |
| ReteIVA | **15 %** | IVA |
| ReteICA | tarifa **del emisor** (`EMISOR_TARIFA_ICA_POR_MIL`, por defecto **9,66 ‰**) | Subtotal |

- Una sola tarifa de ReteFuente (2,5 % "compras"). No distingue servicios, no declarantes ni otros conceptos. ⚠️ Verificar con contador.
- La misma base de 27 UVT se usa para ReteIVA y ReteICA. ⚠️ Verificar con contador (la base de ReteICA es municipal).
- No distingue IVA "exento" de "excluido": ambos son 0 %. ⚠️ Verificar con contador.

**Cómo afecta cada campo del perfil:**

| Campo | Efecto en el código |
|---|---|
| **Régimen** `simple` del comprador | Sin ReteFuente ("no es agente retenedor de renta"). |
| Régimen `ordinario` (o gran contribuyente) | El comprador **es** agente de retención en renta → ReteFuente si supera la base. ⚠️ En la realidad depende de si es persona jurídica. |
| **Responsable de IVA** del comprador | Solo importa cuando el **emisor** es régimen simple (activa ReteIVA). No cambia el IVA que se cobra: eso depende del **emisor** (`emisor.responsableIva`). |
| **Gran contribuyente** del comprador | Activa ReteIVA del 15 % si el emisor es responsable de IVA y no es gran contribuyente. |
| **Autorretenedor** del comprador | **No tiene ningún efecto** en el cálculo. Solo cuenta el autorretenedor del **emisor**, que anula la ReteFuente. |
| **Agente retenedor de ICA** del comprador | Activa ReteICA con la tarifa del emisor. |
| **CIIU** del comprador | **No tiene ningún efecto**: se guarda pero no se usa. |

**Factura de $1.000.000 + IVA 19 %:** subtotal $1.000.000, IVA $190.000, total $1.190.000. Como **$1.000.000 < $1.414.098 (27 UVT)**, el código **no aplica ninguna retención** para ningún perfil, así que el neto es $1.190.000 en los tres casos. Por eso repito el ejemplo con **$2.000.000 + IVA 19 %** (IVA $380.000, total $2.380.000) y emisor por defecto (ordinario, responsable de IVA, no autorretenedor, ICA 9,66 ‰):

| Perfil del comprador | ReteFuente | ReteIVA | ReteICA | Neto a girar |
|---|---:|---:|---:|---:|
| 1. Ordinario, responsable de IVA, no gran contribuyente, no retenedor de ICA | $50.000 | $0 | $0 | **$2.330.000** |
| 2. Gran contribuyente + retenedor de ICA | $50.000 | $57.000 | $19.320 | **$2.253.680** |
| 3. Régimen simple, no retenedor de ICA | $0 | $0 | $0 | **$2.380.000** |
| 4. Cualquiera, con **emisor autorretenedor** (`EMISOR_AUTORRETENEDOR=true`) | $0 | (igual que su fila) | (igual que su fila) | — |

El perfil 1 coincide con la factura #77 de la prueba manual: retenciones $50.000, neto $2.330.000. Las retenciones no bajan el total de la factura; son lo que el cliente paga a la DIAN a nombre de Inventa y luego certifica (se registran en el abono).

---

## h) Validación del NIT con Módulo 11

Archivo: `contracts/tributario-colombia.schema.ts › calcularDigitoVerificacionNitDian`. Se toman los dígitos del NIT **de derecha a izquierda** y se multiplican por los pesos 3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71. Se suman y se calcula el residuo entre 11: si el residuo es 0 o 1, el DV es el residuo; si no, el DV es 11 − residuo.

**Ejemplo con 900123456:**

| Dígito (der→izq) | 6 | 5 | 4 | 3 | 2 | 1 | 0 | 0 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| Peso | 3 | 7 | 13 | 17 | 19 | 23 | 29 | 37 | 41 |
| Producto | 18 | 35 | 52 | 51 | 38 | 23 | 0 | 0 | 369 |

Suma = 586 → 586 mod 11 = 3 → DV = 11 − 3 = **8** → `900123456-8`.

`validarNitColombia` compara el DV ingresado con el calculado y devuelve el sugerido. No hay excepciones: los NIT de demo también tienen DV real (`NITS_SANDBOX_DEMO`).

---

## i) Modelo de datos

```mermaid
erDiagram
    clientes ||--o{ cotizaciones_b2b : cliente_id
    cotizaciones_b2b ||--|{ cotizacion_b2b_items : cotizacion_id
    cotizaciones_b2b |o--o| facturas : factura_id
    clientes ||--o{ solicitudes_credito_b2b : cliente_id
    facturas ||--o| creditos_b2b : "factura_id (UNIQUE)"
    clientes ||--o{ creditos_b2b : cliente_id
    creditos_b2b ||--o{ abonos_credito_b2b : credito_id
    creditos_b2b ||--o{ avisos_pago_credito_b2b : credito_id
    facturas ||--o| facturas_electronicas_dian : factura_id
    facturas_electronicas_dian ||--o{ eventos_radian : factura_electronica_id
```

| Tabla (migración) | Columnas clave |
|---|---|
| `clientes` (008, 013, 017) | `tipo_cliente`, `estado_credito`, `credito_habilitado`, `cupo_credito_aprobado`, `cupo_credito_utilizado`, `plazo_credito_dias`, `nivel_riesgo_credito`, perfil fiscal (`gran_contribuyente`, `responsable_iva`, `autorretenedor`, `regimen_tributario`, `agente_retenedor_ica`, `actividad_ciiu`) |
| `cotizaciones_b2b` (008, 013) | `estado`, `estado_pedido`, `valida_hasta`, `aprobado_por`, `factura_id`, totales y retenciones; único por `(sucursal_id, consecutivo)` |
| `solicitudes_credito_b2b` (014, 017) | Habeas Data (fecha, IP de registro, soporte), representante legal, resultado de la central, matriz de scoring, decisión, pagaré (número, estado, hash, firmante) |
| `creditos_b2b` (010, 016) | `monto`, `saldo` (CHECK 0 ≤ saldo ≤ monto), `capital_inicial`, `saldo_capital`, `impuestos_factura`, `tasa_ibc_ea_referencia`, `fecha_vencimiento`, `estado`, Ley 2157, `dias_simulados_offset` |
| `abonos_credito_b2b` (011, 016) | `monto`, efectivo, retenciones practicadas, certificado, interés cobrado, capital amortizado, `aviso_id` |
| `avisos_pago_credito_b2b` (012) | `monto`, `referencia`, `estado`, `avisado_por`, `revisado_por`, motivo |
| `facturas_electronicas_dian` / `eventos_radian` (015, 017) | CUFE (96 hex, único), QR, estado DIAN, estado RADIAN, título valor / eventos 030–034 con CUDE |

**Por qué son inmutables:** abonos, eventos RADIAN y auditoría son registros de evidencia de dinero o de hechos legales. Si se pudieran editar, alguien podría borrar un pago o cambiar la fecha de una aceptación. Por eso los triggers `BEFORE UPDATE/DELETE` lanzan error:

- `trg_abonos_credito_b2b_bloquea_update` y `_delete` (migración 011);
- `trg_eventos_radian_bloquea_update` y `_delete` (015, reforzado en 017);
- `trg_logs_auditoria_bloquea_update` y `_delete` (`INVENTA_FULL_BD.sql`).

Un error se corrige con un **nuevo** registro, nunca editando el anterior. Lo comprobé: un `UPDATE eventos_radian` falla con "Los eventos RADIAN son jurídicamente inmutables".

---

## j) Glosario

- **Cartera:** lo que los clientes le deben a la empresa.
- **Cupo:** monto máximo que se le fía a un cliente; disponible = aprobado − utilizado.
- **Aval:** visto bueno de un administrador a una cotización antes de facturar.
- **Abono:** pago (total o parcial) de una deuda.
- **Mora:** días de atraso después del vencimiento.
- **NIT:** número tributario de una empresa. **DV:** dígito de verificación, el número después del guion.
- **RUT:** registro de la DIAN donde figuran el NIT y las responsabilidades tributarias.
- **CIIU:** código de la actividad económica de la empresa.
- **Retención:** parte del pago que el cliente le entrega a la DIAN como anticipo de impuestos de quien le vende.
- **Autorretenedor:** empresa autorizada para retenerse a sí misma; a ella no le retienen.
- **Gran contribuyente:** empresa grande designada por la DIAN con obligaciones extra, como retener IVA.
- **Régimen simple (RST):** régimen de renta simplificado para empresas pequeñas.
- **Pagaré:** documento en el que el deudor promete pagar; respalda el cupo.
- **Habeas Data:** derecho a autorizar quién consulta y reporta el historial de crédito.

---

## k) Diferencias con `main`

`git diff main --stat` da 161 archivos cambiados (+12.458 / −1.803). Ya existían en `main`: clientes B2B con cupo, cotizaciones/aval/factura (008) y cartera, abonos y avisos (010–012).

**Lo que solo existe en esta rama:**

- **BD:** migraciones `013` (perfil fiscal, IVA por producto, retenciones), `014` (solicitudes de crédito), `015` (DIAN/RADIAN), `016` (capital vs. impuestos, mora, Ley 2157, simulador) y `017` (correcciones).
- **Dominio:**
  - servicios: `MotorTributarioColombia`, `MotorScoringUnderwritingB2B`, `MaquinaEstadosRadian`, `CalendarioHabilColombia`, `LiquidadorMoraYUsuraColombia`, `ValidadorNitDian`;
  - puertos: `ICentralRiesgoGateway`, `IPagareElectronicoGateway`, `IFacturacionElectronicaGateway`;
  - casos de uso: Evaluar/Firmar underwriting, Emitir/Obtener DIAN, eventos RADIAN, Ley 2157, simulador;
  - verificador de crédito.
- **Plataforma:** mocks de DIAN, central de riesgo y pagaré.
- **API:** `underwriting-b2b.controller.ts`, `dian-radian.controller.ts`, `GET /parametros-fiscales`. Se **eliminó** `POST /clientes/:id/solicitar-credito` y `SolicitarCreditoB2BUseCase`.
- **Contratos:** `tributario-colombia`, `motor-tributario-colombia`, `underwriting-b2b`, `dian-radian`.
- **Frontend:**
  - páginas `/vendedor-b2b/cotizaciones` y `/historial`;
  - componentes por subcarpetas, modal de estudio de crédito, representación DIAN/RADIAN, simulador, edades de cartera;
  - se eliminaron `SoltarCreditoModal`, `MisCotizacionesB2BModal` y `HistorialVentasB2BModal`.
- **Sin commitear:** solo `MANUAL_MODULO_B2B_INVENTA.docx` (no es código).

---

## l) Riesgos e inconsistencias (solo reportados, no corregidos)

### Graves

1. **Se puede saltar la cotización y el aval.** `POST /ventas/facturas` (con `esB2B: true`) y `POST /ventas/facturas/b2b` solo exigen `facturacion:facturar`, que tienen **cajero** y admin (`api/routes/facturacion.routes.ts`; `api/controllers/facturacion/factura.controller.ts › crearFacturaController`). Un cajero puede facturar a crédito B2B sin cotización ni aval. El cupo y la mora sí se validan.
2. **Anular una factura a crédito no cierra la deuda ni libera el cupo.** `AnularFacturaUseCase` y el trigger `trg_facturas_anula_reingresa_stock` solo reingresan stock; `creditos_b2b.saldo` y `clientes.cupo_credito_utilizado` quedan iguales. El cliente queda debiendo una factura anulada y puede caer en mora por ella.
3. **Facturar no es atómico.** `CrearFacturaUseCase.execute` guarda la factura, **después** suma el cupo (`registrarConsumoCredito`) y **después** crea `creditos_b2b`, en operaciones separadas. Si falla un paso intermedio queda una factura a crédito sin obligación o sin cupo consumido.
4. **Condición de carrera en el cupo.** El cupo se verifica antes de guardar (`verificarCreditoDisponibleB2B`) y no hay bloqueo ni CHECK `cupo_credito_utilizado ≤ cupo_credito_aprobado` en la BD. Dos facturas simultáneas pueden pasar el cupo entre las dos.
5. **Acciones legales con permiso de solo lectura.** Registrar eventos RADIAN (`/facturas/:id/radian/eventos`), reemitir DIAN (`/facturas/:id/dian/emitir`), el aviso de Ley 2157 y el simulador solo exigen `facturacion:consultar`, que tiene el **cajero**.
6. **El precio de la cotización lo pone el cliente HTTP.** `CrearCotizacionB2BUseCase` usa `item.precioUnitario` del request sin compararlo con el precio corporativo del catálogo. El aval humano es el único control.

### Medios

7. **Cancelar un pedido no revierte nada.** `ActualizarEstadoPedidoB2BUseCase` pasa a `cancelado` sin anular la factura, devolver stock ni liberar cupo. Además, **no hay pantalla** para cambiar el estado del pedido.
8. **Confirmar un aviso de pago ignora intereses y retenciones.** `ResolverAvisoPagoUseCase` llama `registrarAbonoAtomico` solo con `monto`. El repositorio lo aplica completo a capital (`capitalAmortizado = min(saldoCapital, monto)`), a diferencia de `RegistrarAbonoCreditoUseCase`, que cobra primero los intereses. El resultado depende del camino que se use.
9. **Un nuevo estudio de crédito suspende un crédito ya aprobado.** `EvaluarUnderwritingCreditoB2BUseCase` siempre llama `solicitarCredito(..., 'pendiente_aprobacion')`, incluso si el cliente ya tenía cupo activo, hasta que firme otro pagaré.
10. **La alerta del registro lleva a un callejón sin salida.** `RegistrarClienteUseCase` crea una alerta "apruebe el crédito" para el super-admin, pero `DecidirCreditoClienteB2BUseCase` ya no permite aprobar sin estudio de crédito.
11. **La central de riesgo simulada nunca rechaza un NIT real.** Para NITs distintos de los 3 de demo, el score va de 660 a 869 sin mora (`mock-central-riesgo.adapter.ts › consultarHistorialCrediticio`), así que sin datos reales nunca hay knock-out externo.
12. **La IP del Habeas Data y el OTP no prueban nada en la demo.** La IP es la del equipo que registra y el OTP no se envía; el mock acepta cualquier código de 4 a 6 dígitos distinto de 0000.
13. **El POS cobra IVA 0 % y la B2B 19 %** sobre el mismo producto (`Factura.calcularTotales`). Falta definir si `precio_venta` incluye IVA.
14. **Campos del perfil fiscal que no se usan:** `autorretenedor` del comprador y `actividad_ciiu` se guardan pero el motor tributario los ignora.
15. **La mora siempre va a la tasa de usura máxima**, porque no existe tasa pactada por cliente.

### Menores

16. Los estados `borrador` y `vencida` de cotización existen en el enum y el CHECK, pero no hay proceso que los use o persista (la vencida solo se calcula).
17. Datos demo: el único admin de sucursal es de *Sede Norte*, así que las cotizaciones del vendedor (*Sede Centro*) solo las puede avalar el super-admin. Además, todos los productos del catálogo están al 19 %.
18. `INVENTA_COMPLETO_WORKBENCH.sql` no incluye las migraciones 013–017. Las bases `inventa_emp_*` no tienen la 017 aplicada.

### Pruebas que faltan

Hay pruebas para scoring, cartera/mora/Ley 2157, DIAN/RADIAN, abonos, resolver aviso, cotización→factura y correcciones (`Backend/packages/core/tests/facturacion/`). **Faltan:**

- `EvaluarUnderwritingCreditoB2BUseCase` y `FirmarPagareElectronicoUseCase` (solo se probaron a mano por API).
- `AvalarCotizacionB2BUseCase` revalidando crédito.
- `FacturarCotizacionB2BUseCase` cuando cambia la tarifa del catálogo.
- `ActualizarEstadoPedidoB2BUseCase`, `AvisarPagoCreditoUseCase`, `EnviarAvisoPrevioLey2157UseCase`.
- El simulador encendido (reloj por cliente).
- Anulación de factura a crédito.
- Concurrencia de cupo.
- Integración contra MySQL de los triggers.
- Todo el frontend B2B (no hay pruebas de componentes B2B).
