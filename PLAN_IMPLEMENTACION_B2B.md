# PLAN DE IMPLEMENTACIÓN — Módulo B2B Colombia (Tributario, Underwriting, Facturación Electrónica DIAN/RADIAN y Cartera)

> **Proyecto:** Inventa ERP / POS Multi-Sucursal  
> **Rama activa:** `feature/vendedor-b2b-vistas-y-logica`  
> **Enfoque arquitectónico:** Clean Architecture + DDD + Patrón Puertos y Adaptadores (*Adapter Pattern* listo para Sandbox/Demo hoy y conectable a proveedores reales en producción sin tocar el dominio).

---

## 0. Correcciones de lógica de negocio aplicadas (dic. 2026)

Esta versión del plan corrige errores detectados en la revisión. Donde el texto de abajo contradiga esta sección, **manda esta sección**.

| # | Antes (error) | Ahora (corregido) |
| :-- | :-- | :-- |
| 1 | La cotización/factura aceptaba `tarifaIva` desde el request (se podía facturar al 0% un producto del 19%). | La tarifa sale **siempre del catálogo**; el campo se eliminó del contrato. Si cambia entre cotizar y facturar, se pide recotizar. |
| 2 | El simulador hacía `UPDATE` de la fecha de los eventos 030/032 y el trigger lo permitía. | Eventos RADIAN **100% inmutables** (migración 017). El simulador usa un reloj simulado y no reescribe nada. |
| 3 | Habeas Data y pagaré con la IP del vendedor, OTP fijo `999999` y NIT como documento del firmante. | Los otorga el **representante legal** (nombre, cédula, correo, soporte firmado). El pagaré solo lo firma esa misma cédula. Se eliminó la auto-firma. |
| 4 | Dos caminos para dar crédito (solicitud manual vieja + Underwriting) y un interruptor para habilitar crédito a mano. | Único camino: Underwriting. El Super Admin solo aprueba con estudio sin knock-out, pagaré firmado y cupo ≤ capacidad. El interruptor solo suspende/reactiva. |
| 5 | `tarifa_ica_por_mil` guardada en el cliente. | La tarifa ICA es del **emisor** (actividad + municipio, por configuración). Del cliente solo se guarda `agente_retenedor_ica`. |
| 6 | El motor usaba siempre un emisor por defecto. | El perfil fiscal del emisor se configura (`EMISOR_*` en `.env`) y se inyecta desde `container.ts`. |
| 7 | `regimen_tributario` incluía `'no_responsable'` y `tipoDocumento` incluía `'RUT'`. | Régimen de renta (`ordinario`/`simple`) y responsabilidad de IVA son datos separados. Tipos de documento: `CC`/`NIT`. |
| 8 | RADIAN sin evento 031, festivos solo fijos y conteo en UTC. | Evento **031 (Reclamo)**, calendario completo (Ley Emiliani + Semana Santa) y **hora de Bogotá**. |
| 9 | Simulador encendido por defecto y con un "hoy" distinto por obligación. | Apagado por defecto (`B2B_SANDBOX_SIMULADOR_ACTIVO=true` solo para demos) y un reloj por cliente. |
| 10 | NITs de demo con DV inventado y una excepción en el validador. | NITs con DV real: `900111111-0`, `900222222-6`, `900333333-1`. Sin excepciones. |
| 11 | Mora/cupo validados solo al cotizar. | Revalidación al **cotizar, avalar y facturar** (`verificarCreditoDisponibleB2B`). |
| 12 | IBC 19% y UVT fijos en el código; "no cobrar interés sobre IVA" presentado como ley. | UVT e IBC con vigencia por configuración. No cobrar mora sobre el IVA es **política de la empresa**, no norma. |
| 13 | Rangos de edades `0-30` mezclaban "al día" con mora. | `al_dia`, `1_30`, `31_60`, `61_90`, `mas_90`. |
| 14 | La vista previa de impuestos del frontend era una copia con reglas y UVT distintas. | Una sola función pura en `@inventa/contracts` para frontend y backend + `GET /ventas/parametros-fiscales`. |
| 15 | Modales duplicados de cotizaciones/historial además de las páginas. | Solo las páginas `/vendedor-b2b/cotizaciones` y `/vendedor-b2b/historial`. |

**Pendiente / decisiones abiertas:** el POS B2C mantiene IVA 0 hasta definir si `precio_venta` incluye IVA; falta la numeración con resolución DIAN (rango autorizado); en Colombia el POS también debe emitir documento electrónico (fuera del alcance de este módulo).

---

## 1. Diagnóstico de la Estructura Actual

Estado del proyecto al iniciar el módulo:

### 1.1 Stack Tecnológico Exacto
* **Monorepo & Contratos Compartidos:** Esquemas de validación y DTOs centralizados en `@inventa/contracts` (`Shared/contracts/`, TypeScript + Zod).
* **Backend (`Backend/`):**
  * **Runtime:** Deno `2.x` (`deno.json` con workspaces estrictos).
  * **Framework HTTP:** Hono `^4.6.11` montado en `http://localhost:8017` (`Backend/apps/api/src/main.ts`), con documentación OpenAPI/Swagger en `/swagger`.
  * **ORM y Base de Datos:** MySQL `8.0+` (InnoDB) con Drizzle ORM `^0.38.4` y `mysql2/promise` `^3.12.0`. Esquema multiempresa (*una base central `inventa_central` + una base operativa por empresa `inventa`*, gestionado con `aprovisionador.ts`).
  * **Seguridad y Criptografía:** `argon2` (Argon2id), `jose` (JWT HS256), Web Crypto API nativa de Deno (`crypto.subtle` disponible para SHA-256 / SHA-384 sin dependencias externas).
  * **Servidor IA:** Servidor MCP (`Backend/apps/mcp-server/`) con `@modelcontextprotocol/sdk`.
* **Frontend (`Frontend/`):**
  * **Framework:** Next.js `16.3.6` (App Router, `--webpack`), React `19.2.8`, TypeScript `^5`, Tailwind CSS `v4`.
  * **Librerías instaladas:** `lucide-react` (iconografía), `zod`, y **`qrcode-generator` (`2.0.4`)** — ya disponible en `Frontend/package.json` para renderizar códigos QR DIAN sin instalar paquetes extra.

### 1.2 Arquitectura, Carpetas y Convenciones Existentes
El proyecto aplica **Clean Architecture + DDD** regido por `GEMINI.md` y `Docs/adr/0001-architecture-rules.md`:
1. `Backend/packages/shared-kernel`: Primitivas puras (`Result<T, E>`, `DomainError`). Sin dependencias externas.
2. `Shared/contracts`: Esquemas Zod y DTOs compartidos entre Backend y Frontend.
3. `Backend/packages/core`: Entidades, Value Objects, Servicios de Dominio, Puertos (`repositories/` y `application/ports/`) y Casos de Uso. **Prohibido importar infraestructura aquí.**
4. `Backend/packages/database`: Esquemas Drizzle (`src/schema/`), repositorios MySQL (`src/repositories/`), mappers, migraciones SQL (`Docs/database/cambios/`) y `aprovisionador.ts`.
5. `Backend/packages/platform`: Implementaciones técnicas y adaptadores externos/simulados (ej. `src/pagos/pasarela-simulada.ts` implementa `IPasarelaPagos` — precedente directo del **Adapter Pattern** que seguiremos).
6. `Backend/packages/composition/src/container.ts`: Único *Composition Root* (`createContainer`) que ensambla repositorios, adaptadores de plataforma y casos de uso.
7. `Backend/apps/api`: Controladores HTTP delgados, validación Zod en frontera, `presentResult` (mapeo declarativo `DomainError.code` → código HTTP) y rutas bajo el prefijo `/ventas` (`facturacion.routes.ts`).
8. `Frontend/src/features/<modulo>`: Arquitectura modular por *feature* (`api/`, `components/`, `hooks/`, `types/`) consumida desde `Frontend/src/app/(panel)/`.

### 1.3 Estado Actual del Módulo y Vista B2B
Lo que **ya existe y funciona hoy** en el código:
* **Clientes B2B (`clientes`):**
  * Entidad `Cliente` (`Cliente.ts`) y casos de uso `RegistrarClienteUseCase`, `ActualizarClienteUseCase`, `BuscarClientesUseCase`, `SimularCreditoClienteB2BUseCase`, `SolicitarCreditoB2BUseCase`, `DecidirCreditoClienteB2BUseCase`.
  * Soporta `tipoDocumento` (`CC | NIT | RUT`), `tipoCliente` (`B2C | B2B`), `ganancia_neta_mensual`, `antiguedad_empresa_meses`, `plazo_credito_dias` (`15 | 30 | 45 | 60`), `cupo_credito_sugerido`, `cupo_credito_aprobado`, `cupo_credito_utilizado`, `nivel_riesgo_credito` y `estado_credito`.
* **Cotizaciones y Pedidos B2B (`cotizaciones_b2b`, `cotizacion_b2b_items`):**
  * Flujo *Modo A*: El Vendedor B2B crea cotización (`POST /ventas/cotizaciones-b2b`) → Admin de Sucursal da aval (`PUT /ventas/cotizaciones-b2b/:id/avalar`) → Vendedor B2B factura (`POST /ventas/cotizaciones-b2b/:id/facturar` vía `FacturarCotizacionB2BUseCase`, que delega en `CrearFacturaUseCase` sin exigir turno de caja físico y mueve Kardex mediante triggers MySQL).
* **Facturación (`facturas`, `factura_items`, `factura_pagos`):**
  * `Factura.calcularTotales` actualmente fija **`iva = 0`** de forma estática (línea 46 de `Factura.ts`: *"En el modelo actual el IVA base es 0.00 — decisión abierta para fases fiscales"*).
  * Triggers activos en MySQL: `trg_factura_items_check_stock`, `trg_factura_items_genera_salida`, `trg_factura_pagos_check_total` (`SUM(monto) <= facturas.total`), `trg_factura_pagos_check_credito` y `trg_facturas_anula_reingresa_stock`.
* **Cartera B2B (`creditos_b2b`, `abonos_credito_b2b`, `avisos_pago_credito_b2b`):**
  * Migraciones `010`, `011` (con triggers append-only en abonos) y `012`.
  * Endpoints en `/ventas`: `GET /empresas-b2b`, `GET /empresas-b2b/:id`, `GET /cartera-b2b`, `GET /mora-b2b`, `POST /creditos-b2b/:id/avisar-pago`, `GET /avisos-pago`, `PUT /avisos-pago/:id/resolver`, `POST /creditos-b2b/:id/abonos`.
* **Vista Frontend Vendedor B2B (`Frontend/src/features/vendedor-b2b` y `src/app/(panel)/vendedor-b2b`):**
  * Rutas actuales: `/vendedor-b2b` (catálogo + panel cotización + modales locales) y `/vendedor-b2b/empresas` + `/vendedor-b2b/empresas/[id]`.
  * **Problema detectado en UI:** Hay 21 componentes planos en una sola carpeta `components/`; además, en el Sidebar los ítems *"Mis cotizaciones"* e *"Historial de facturas"* son acciones modales acopladas a `/vendedor-b2b/page.tsx` (si el usuario hace clic desde `/vendedor-b2b/empresas`, redirige sin abrir la vista).

### 1.4 Brechas Identificadas (Qué Falta e Integración sin Rupturas)
1. **Tributaria y RUT:** No existe validación Módulo 11 de NIT, ni perfil fiscal en `clientes` (Gran Contribuyente, Responsable IVA, Autorretenedor, Régimen Simple), ni `tarifa_iva` (`0% | 5% | 19%`) en `productos`/líneas, ni cálculo de ReteFuente, ReteIVA y ReteICA.
2. **Underwriting y Centrales:** `EvaluadorCreditoB2B` solo aplica un porcentaje simple sobre ganancia neta; no registra Habeas Data (fecha, hora, IP), ni soportes documentales (RUT, Cámara de Comercio), ni consulta un puerto `ICentralRiesgoGateway` (Datacrédito/TransUnion Mock con los 3 NITs semilla y *Knock-out rule*), ni aplica la matriz ponderada `40% / 25% / 25% / 10%`, ni gestiona pagaré electrónico.
3. **Facturación Electrónica DIAN y RADIAN:** No existe generación de CUFE SHA-384, ni `IFacturacionElectronicaGateway` (`MockDianService`), ni representación gráfica con QR DIAN, ni máquina de estados RADIAN (`030 → 032 → 033 / 034` a los 3 días hábiles para Título Valor).
4. **Cartera Avanzada Colombia y Simulador Demo:**
   * `creditos_b2b` no separa `capital_base` vs `impuestos` (indispensable para liquidar intereses moratorios **solo sobre capital** sin anatocismo ni interés sobre IVA).
   * No existe cruce de retenciones en abonos, ni liquidación diaria de mora topada a usura (`1.5 × IBC`), ni **bloqueo automático de cupo a `$0` desde el día +1 de mora**, ni clasificación por edades (*Aging* `0-30, 31-60, 61-90, +90`), ni gestión del **Aviso Previo Ley 2157 (20 días calendario)**, ni el control interactivo **"Simular paso del tiempo (+35 días)"**.

---

## 2. Arquitectura Propuesta (Patrón Adaptador + Clean Architecture)

### 2.1 Diseño del Patrón Adaptador (*Ports & Adapters*)
Definiremos **3 puertos de salida** en `Backend/packages/core/src/modules/facturacion/application/ports/` y sus **adaptadores Sandbox/Mock** en `Backend/packages/platform/src/`, inyectados desde `Backend/packages/composition/src/container.ts` según variables de entorno (`B2B_GATEWAY_MODE=mock | produccion`, por defecto `mock`):

```mermaid
flowchart LR
    UI["Frontend Vista B2B\n(Next.js 16)"] --> API["API Hono /ventas\n(Validación Zod)"]
    API --> UC["Casos de Uso B2B\n(@inventa/core)"]
    UC --> DOM["Servicios de Dominio Puro\n• ValidadorNitDian (Mód. 11)\n• MotorTributarioColombia\n• MotorScoringUnderwriting\n• MaquinaEstadosRadian\n• LiquidadorMoraUsura"]
    UC --> P1["Port: ICentralRiesgoGateway"]
    UC --> P2["Port: IFacturacionElectronicaGateway"]
    UC --> P3["Port: IPagareElectronicoGateway"]
    P1 -.-> A1["MockCentralRiesgoAdapter\n(Datacrédito/TransUnion Sandbox)"]
    P2 -.-> A2["MockDianService\n(CUFE SHA-384 + UBL + RADIAN)"]
    P3 -.-> A3["MockPagareElectronicoAdapter\n(Firma OTP / Desmaterializado)"]
```

En el futuro, para salir a producción con un Proveedor Tecnológico autorizado (ej. Siigo/Carvajal/Cadena, Datacrédito Experian, Deceval), bastará con crear `ExperianCentralRiesgoAdapter` o `ProveedorTecnologicoDianAdapter` en `packages/platform` y conmutarlo en `container.ts`, **con cero cambios en `core` ni en `Frontend`**.

### 2.2 Archivos Nuevos a Crear (Rutas Exactas)

#### A. Base de Datos (`Docs/database/cambios/`)
1. `Docs/database/cambios/013-perfil-tributario-y-tarifas-iva.sql` — Campos RUT/fiscales en `clientes`, `tarifa_iva` en `productos`, y columnas de desglose tributario/retenciones en `cotizaciones_b2b`, `cotizacion_b2b_items`, `facturas` y `factura_items`.
2. `Docs/database/cambios/014-underwriting-habeas-data-y-pagares.sql` — Tabla `solicitudes_credito_b2b` (Habeas Data con fecha/hora/IP, referencias RUT/Cámara de Comercio, resultado Central de Riesgo, desglose Scoring `40/25/25/10` y pagaré electrónico).
3. `Docs/database/cambios/015-facturacion-electronica-dian-radian.sql` — Tablas `facturas_electronicas_dian` (CUFE SHA-384, QR data, código respuesta DIAN, estado título valor) y `eventos_radian` (append-only con triggers de inmutabilidad: `030`, `032`, `033`, `034`).
4. `Docs/database/cambios/016-cartera-mora-usura-ley2157.sql` — Columnas aditivas en `creditos_b2b` (`capital_inicial`, `impuestos_factura`, `saldo_capital`, `retenciones_aplicadas`, `tasa_mora_ea_aplicada`, `aviso_ley2157_enviado_en`, `dias_simulados_offset`) y en `abonos_credito_b2b` (`monto_efectivo`, `retefuente_practicada`, `reteiva_practicada`, `reteica_practicada`, `certificado_retencion_ref`, `interes_mora_cobrado`, `capital_amortizado`).

#### B. Contratos Compartidos (`Shared/contracts/src/facturacion/`)
5. `Shared/contracts/src/facturacion/tributario-colombia.schema.ts` — Esquemas Zod y DTOs de perfil fiscal RUT, tarifas IVA (`0 | 5 | 19`), desglose de impuestos/retenciones y helper puro de validación NIT Módulo 11.
6. `Shared/contracts/src/facturacion/underwriting-b2b.schema.ts` — Esquemas de solicitud formal con Habeas Data obligatorio, documentos soporte, respuesta de Central de Riesgo, matriz de scoring y firma de pagaré electrónico.
7. `Shared/contracts/src/facturacion/dian-radian.schema.ts` — Esquemas y DTOs de emisión/validación DIAN, estructura CUFE, QR, representación gráfica y registro de eventos RADIAN (`030`, `032`, `033`, `034`).

#### C. Dominio y Casos de Uso (`Backend/packages/core/src/modules/facturacion/`)
8. `Backend/packages/core/src/modules/facturacion/domain/services/ValidadorNitDian.ts` — Algoritmo oficial Módulo 11 DIAN + soporte explícito y controlado de alias para los 3 NITs semilla de demostración.
9. `Backend/packages/core/src/modules/facturacion/domain/services/MotorTributarioColombia.ts` — Cálculo determinista de IVA (`0%, 5%, 19%`), ReteFuente, ReteIVA y ReteICA según perfil fiscal del cliente y emisor.
10. `Backend/packages/core/src/modules/facturacion/domain/services/MotorScoringUnderwritingB2B.ts` — Matriz ponderada (`40% externo + 25% interno + 25% capacidad + 10% antigüedad`) y *Knock-out rules*.
11. `Backend/packages/core/src/modules/facturacion/domain/services/MaquinaEstadosRadian.ts` — Reglas de transición legal `030 → 032 → 033 | 034` (cálculo de 3 días hábiles colombianos para aceptación tácita y marcación como Título Valor).
12. `Backend/packages/core/src/modules/facturacion/domain/services/LiquidadorMoraYUsuraColombia.ts` — Interés diario moratorio **solo sobre saldo de capital**, conversión exponencial desde tasa de usura `1.5 × IBC`, edades de cartera (`0-30, 31-60, 61-90, +90`) y estado Ley 2157 (20 días calendario).
13. `Backend/packages/core/src/modules/facturacion/application/ports/ICentralRiesgoGateway.ts`
14. `Backend/packages/core/src/modules/facturacion/application/ports/IFacturacionElectronicaGateway.ts`
15. `Backend/packages/core/src/modules/facturacion/application/ports/IPagareElectronicoGateway.ts`
16. `Backend/packages/core/src/modules/facturacion/domain/repositories/ISolicitudCreditoB2BRepository.ts`
17. `Backend/packages/core/src/modules/facturacion/domain/repositories/IFacturaElectronicaRepository.ts`
18. `Backend/packages/core/src/modules/facturacion/application/use-cases/EvaluarUnderwritingCreditoB2BUseCase.ts` — Orquesta Habeas Data, documentos, consulta a Central de Riesgo, scoring ponderado, auto-decisión (Triple A / Condicionada / Knock-out) y emisión de pagaré.
19. `Backend/packages/core/src/modules/facturacion/application/use-cases/FirmarPagareElectronicoUseCase.ts` — Firma simulada del pagaré y activación efectiva del cupo aprobado.
20. `Backend/packages/core/src/modules/facturacion/application/use-cases/EmitirFacturaElectronicaDianUseCase.ts` — Valida y transmite ante `IFacturacionElectronicaGateway`, persiste CUFE SHA-384 y QR.
21. `Backend/packages/core/src/modules/facturacion/application/use-cases/RegistrarEventoRadianUseCase.ts` — Registra `030`, `032`, `033` o evalúa `034` (aceptación tácita tras 3 días hábiles) y actualiza condición de Título Valor.
22. `Backend/packages/core/src/modules/facturacion/application/use-cases/EnviarAvisoPrevioLey2157UseCase.ts` — Emite notificación previa al reporte negativo e inicia conteo de 20 días calendario.
23. `Backend/packages/core/src/modules/facturacion/application/use-cases/SimularPasoTiempoCreditoUseCase.ts` — Caso de uso exclusivo de Sandbox/Demo para adelantar el reloj (+35 días / +5 días hábiles o restaurar) sobre una factura/obligación a crédito, disparando en vivo mora, intereses sobre capital, bloqueo de cupo a `$0`, aceptación tácita RADIAN `034` y estado Ley 2157.

#### D. Adaptadores Mock / Sandbox (`Backend/packages/platform/src/`) y Persistencia (`Backend/packages/database/src/`)
24. `Backend/packages/platform/src/riesgo/mock-central-riesgo.adapter.ts` — Implementa `ICentralRiesgoGateway` con los 3 NITs semilla (`900111111-0`, `900222222-6`, `900333333-1`).
25. `Backend/packages/platform/src/dian/mock-dian.service.ts` — Implementa `IFacturacionElectronicaGateway` con validación estructural/matemática, respuestas `00 - Validado` / códigos de rechazo DIAN, y cálculo real **SHA-384 del CUFE**.
26. `Backend/packages/platform/src/riesgo/mock-pagare-electronico.adapter.ts` — Implementa `IPagareElectronicoGateway`.
27. `Backend/packages/database/src/schema/b2b-colombia.schema.ts` — Definiciones Drizzle de `solicitudes_credito_b2b`, `facturas_electronicas_dian` y `eventos_radian`.
28. `Backend/packages/database/src/repositories/facturacion/drizzle-solicitud-credito-b2b.repository.ts`
29. `Backend/packages/database/src/repositories/facturacion/drizzle-factura-electronica.repository.ts`
30. `Backend/apps/api/src/controllers/facturacion/dian-radian.controller.ts` y `underwriting-b2b.controller.ts`

#### E. Frontend — Reorganización de Vistas y Componentes B2B (`Frontend/src/`)
31. Nuevas rutas de primer nivel en `Frontend/src/app/(panel)/vendedor-b2b/`:
    * `cotizaciones/page.tsx` (`/vendedor-b2b/cotizaciones` — Gestión integral de cotizaciones y facturación electrónica).
    * `historial/page.tsx` (`/vendedor-b2b/historial` — Facturas electrónicas emitidas, CUFE/QR y consola de eventos RADIAN).
32. Nuevos componentes especializados organizados por subcarpetas en `Frontend/src/features/vendedor-b2b/components/`:
    * `tributario/PerfilFiscalBadge.tsx` y `DesgloseTributarioCard.tsx` (IVA 0/5/19% + ReteFuente, ReteIVA, ReteICA + Neto a pagar).
    * `riesgo/UnderwritingSolicitudModal.tsx` (Habeas Data, adjuntos RUT/Cámara, selector rápido de NITs semilla de prueba, velocímetro de Score Datacrédito y matriz `40/25/25/10` + firma de Pagaré Electrónico).
    * `dian/RepresentacionGraficaDianModal.tsx` (Factura electrónica formato DIAN, CUFE SHA-384 copiable, QR real generado con `qrcode-generator`, estado Título Valor).
    * `dian/RadianTimelineModal.tsx` (Línea de tiempo interactiva `030 → 032 → 033 / 034` para demostrar Título Valor).
    * `cartera/EdadesCarteraBar.tsx` (Aging `Al día`, `1-30`, `31-60`, `61-90`, `+90 días`), `LiquidacionPagoRetencionesModal.tsx` y `AvisoLey2157Banner.tsx`.
    * `demo/SimuladorTiempoB2BPanel.tsx` (Panel/Botón destacado de Demo en vivo: **"+35 días (Simular Mora, Bloqueo y Ley 2157)"**, **"+5 días hábiles (Aceptación Tácita RADIAN 034)"** y **"Restaurar tiempo"**).
33. Nuevos hooks desacoplados en `Frontend/src/features/vendedor-b2b/hooks/`:
    * `useCotizacionesB2B.ts`, `useFacturacionElectronicaB2B.ts`, `useUnderwritingB2B.ts`.

#### F. Pruebas Unitarias, Funcionales y Guía de Exposición Final
34. `Backend/packages/core/tests/facturacion/validador-nit-dian.test.ts`
35. `Backend/packages/core/tests/facturacion/motor-tributario-colombia.test.ts`
36. `Backend/packages/core/tests/facturacion/underwriting-scoring-b2b.test.ts`
37. `Backend/packages/core/tests/facturacion/dian-cufe-radian.test.ts`
38. `Backend/packages/core/tests/facturacion/cartera-mora-usura-ley2157.test.ts`
39. `Http/33-b2b-colombia-dian-radian-cartera.http`
40. `GUIA_PRUEBAS_Y_EXPOSICION_B2B.md` — Entregable final obligatorio en la raíz del proyecto (checklist técnico + guion de sustentación en vivo 3–5 min + banco de preguntas difíciles de jurados).

### 2.3 Archivos Existentes a Modificar (Sin Romper Retrocompatibilidad)
* `Shared/contracts/src/index.ts`, `cliente.schema.ts`, `factura.schema.ts`, `cotizacion-b2b.schema.ts`, `cartera.schema.ts`, `inventario/producto.schema.ts`, `administracion/auditoria.catalogo.ts` — Campos opcionales/con `default` para no romper flujos POS B2C existentes.
* `Backend/packages/core/mod.ts` — Exportación de nuevos puertos, entidades, errores y casos de uso.
* `Backend/packages/core/src/modules/facturacion/domain/entities/{Cliente.ts, Factura.ts, CotizacionB2B.ts, CreditoB2B.ts}` y `FacturacionErrors.ts` — Soporte fiscal, bloqueo por mora desde día +1 (`bloqueadoPorMora`), liquidación de interés sobre capital y edades.
* `Backend/packages/core/src/modules/facturacion/application/use-cases/{RegistrarClienteUseCase.ts, CrearCotizacionB2BUseCase.ts, CrearFacturaUseCase.ts, FacturarCotizacionB2BUseCase.ts, RegistrarAbonoCreditoUseCase.ts, ListarEmpresasB2BUseCase.ts, ObtenerEmpresaB2BDetalleUseCase.ts, ListarCarteraUseCase.ts, ListarEmpresasEnMoraUseCase.ts}` — Integración del motor tributario, bloqueo automático día +1 de mora, emisión electrónica DIAN automática en B2B y cruce de retenciones.
* `Backend/packages/database/src/schema/{facturacion.schema.ts, cartera.schema.ts, inventario.schema.ts, index.ts}`, mappers y repositorios Drizzle correspondientes + `tenancy/aprovisionador.ts` (registrar migraciones `013..016`) + `seeds/demo.data.ts` y `seeds/demo.seed.ts` (sembrar los 3 NITs semilla listos para demostración).
* `Backend/packages/composition/src/container.ts` — Inyección de `MockCentralRiesgoAdapter`, `MockDianService`, `MockPagareElectronicoAdapter` y nuevos casos de uso.
* `Backend/apps/api/src/routes/facturacion.routes.ts` y `src/presenters/result.presenter.ts` — Nuevas rutas y códigos HTTP de error (`422` / `409`).
* `Frontend/src/features/vendedor-b2b/` — Reorganización limpia de `components/` en subcarpetas con *barrel exports* intactos (`index.ts`), actualización de `vendedor-b2b.navigation.config.ts` a rutas reales, e integración visual en `/vendedor-b2b`, `/vendedor-b2b/cotizaciones`, `/vendedor-b2b/historial` y `/vendedor-b2b/empresas`.
* `CLAUDE.md` / `Docs/database/README.md` / `Docs/database/INVENTA_COMPLETO_WORKBENCH.sql` — Sincronización obligatoria según Regla 7 de `GEMINI.md`.

---

## 3. Modelo de Datos y Migraciones Aditivas (MySQL 8.0)

Todas las migraciones serán **100% aditivas** y compatibles con los triggers actuales de MySQL (`trg_factura_pagos_check_total`, `trg_abonos_credito_b2b_bloquea_update`, etc.):

### 3.1 Extensión de Tablas Existentes (`013` y `016`)
* **`productos`:**
  * `tarifa_iva DECIMAL(5,2) NOT NULL DEFAULT 19.00` (`CHECK (tarifa_iva IN (0.00, 5.00, 19.00))`).
* **`clientes`:**
  * `digito_verificacion CHAR(1) NULL`
  * `gran_contribuyente TINYINT(1) NOT NULL DEFAULT 0`
  * `responsable_iva TINYINT(1) NOT NULL DEFAULT 0` (`1` por defecto al registrar B2B)
  * `autorretenedor TINYINT(1) NOT NULL DEFAULT 0`
  * `regimen_tributario VARCHAR(25) NOT NULL DEFAULT 'ordinario'` (`'ordinario' | 'simple' | 'no_responsable'`)
  * `tarifa_ica_por_mil DECIMAL(6,3) NOT NULL DEFAULT 9.660`
  * `actividad_ciiu VARCHAR(10) NULL`
* **`cotizacion_b2b_items` y `factura_items`:**
  * `tarifa_iva DECIMAL(5,2) NOT NULL DEFAULT 0.00`, `valor_iva DECIMAL(14,2) NOT NULL DEFAULT 0.00`.
* **`cotizaciones_b2b` y `facturas`:**
  * `retefuente DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `reteiva DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `reteica DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `total_retenciones DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `neto_a_pagar DECIMAL(14,2) NOT NULL DEFAULT 0.00` *(Nota: `facturas.total` sigue siendo `subtotal + iva` para preservar intacto `trg_factura_pagos_check_total`)*.
* **`creditos_b2b`:**
  * `capital_inicial DECIMAL(14,2) NOT NULL` *(igual al `subtotal` antes de impuestos de la factura; base exclusiva para intereses de mora)*
  * `impuestos_factura DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `saldo_capital DECIMAL(14,2) NOT NULL`
  * `retenciones_aplicadas DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `intereses_mora_acumulados_pagados DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `tasa_ibc_ea_referencia DECIMAL(6,3) NOT NULL DEFAULT 19.000` *(IBC vigente al liquidar; Usura = `1.5 × IBC`)*
  * `aviso_ley2157_fecha DATETIME NULL` *(marca de envío del preaviso de 20 días calendario)*
  * `aviso_ley2157_estado VARCHAR(30) NOT NULL DEFAULT 'sin_aviso'` (`'sin_aviso' | 'aviso_enviado' | 'habilitado_reporte' | 'subsanado'`)
  * `dias_simulados_offset INT NOT NULL DEFAULT 0` *(permite simular `+35 días` y restaurar con exactitud matemática en demos)*.
* **`abonos_credito_b2b` (mantiene triggers append-only intactos):**
  * `monto_efectivo DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `retefuente_practicada DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `reteiva_practicada DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `reteica_practicada DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `certificado_retencion_ref VARCHAR(80) NULL`
  * `interes_mora_cobrado DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  * `capital_amortizado DECIMAL(14,2) NOT NULL DEFAULT 0.00`
  *(Donde `monto` amortizado al principal de la obligación = `monto_efectivo_a_principal + total_retenciones_practicadas`, manteniendo `chk_creditos_b2b_saldo` consistente).*

### 3.2 Nuevas Tablas (`014` y `015`)
1. **`solicitudes_credito_b2b`:**
   * `id_solicitud CHAR(36) PK`, `cliente_id CHAR(36) FK → clientes`, `solicitado_por CHAR(36) FK → usuarios`
   * **Habeas Data:** `habeas_data_aceptado TINYINT(1) NOT NULL`, `habeas_data_fecha DATETIME NOT NULL`, `habeas_data_ip VARCHAR(45) NOT NULL`, `habeas_data_version VARCHAR(30) NOT NULL`
   * **Soportes:** `documento_rut_ref VARCHAR(255) NOT NULL`, `documento_camara_comercio_ref VARCHAR(255) NOT NULL`, `estados_financieros_ref VARCHAR(255) NULL`
   * **Central de Riesgo & Scoring:** `central_consultada VARCHAR(40)`, `score_externo INT`, `calificacion_externa VARCHAR(10)`, `mora_activa_dias_externa INT`, `puntaje_externo_40 DECIMAL(5,2)`, `puntaje_interno_25 DECIMAL(5,2)`, `puntaje_capacidad_25 DECIMAL(5,2)`, `puntaje_antiguedad_10 DECIMAL(5,2)`, `score_ponderado_final DECIMAL(5,2)`, `regla_knockout_aplicada VARCHAR(120) NULL`
   * **Decisión & Pagaré:** `decision VARCHAR(30)` (`'aprobado_automatico' | 'aprobado_condicionado' | 'rechazado_knockout' | 'pendiente_superadmin'`), `cupo_otorgado DECIMAL(14,2)`, `plazo_otorgado_dias SMALLINT`, `pagare_numero VARCHAR(40) NULL`, `pagare_estado VARCHAR(25) NOT NULL DEFAULT 'no_requerido'`, `pagare_hash_sha256 CHAR(64) NULL`, `pagare_firmado_en DATETIME NULL`, `pagare_firmado_ip VARCHAR(45) NULL`, `created_at DATETIME`.
2. **`facturas_electronicas_dian`:**
   * `id_factura_electronica CHAR(36) PK`, `factura_id CHAR(36) UNIQUE FK → facturas`
   * `prefijo VARCHAR(10) NOT NULL DEFAULT 'SETT'`, `numero_documento_dian VARCHAR(30) NOT NULL`, `ambiente CHAR(1) NOT NULL DEFAULT '2'` (`'2'` Habilitación/Sandbox, `'1'` Producción)
   * `cufe CHAR(96) NOT NULL UNIQUE COLLATE utf8mb4_bin` *(Hash SHA-384 hexadecimal de 96 caracteres)*
   * `qr_contenido VARCHAR(600) NOT NULL`, `xml_resumen MEDIUMTEXT NULL`
   * `codigo_respuesta_dian VARCHAR(10) NOT NULL` (`'00'` validado o código de rechazo), `mensaje_respuesta_dian VARCHAR(255) NOT NULL`, `estado_dian VARCHAR(25) NOT NULL` (`'validada' | 'rechazada'`)
   * `estado_radian_actual VARCHAR(10) NULL` (`NULL | '030' | '032' | '033' | '034'`), `es_titulo_valor TINYINT(1) NOT NULL DEFAULT 0`, `fecha_validacion DATETIME NOT NULL`.
3. **`eventos_radian` (Append-Only con Triggers `BEFORE UPDATE` y `BEFORE DELETE`):**
   * `id_evento_radian CHAR(36) PK`, `factura_electronica_id CHAR(36) FK → facturas_electronicas_dian`, `factura_id CHAR(36) FK → facturas`
   * `codigo_evento CHAR(3) NOT NULL` (`CHECK IN ('030','032','033','034')`), `descripcion_evento VARCHAR(120) NOT NULL`
   * `cude CHAR(96) NOT NULL COLLATE utf8mb4_bin` *(SHA-384 único del evento RADIAN)*
   * `fecha_evento DATETIME NOT NULL`, `es_automatico_tacito TINYINT(1) NOT NULL DEFAULT 0`, `registrado_por CHAR(36) NULL FK → usuarios`, `observacion VARCHAR(255) NULL`.

---

## 4. Plan Paso a Paso por Fases (Tareas Atómicas)

### Fase 1: Contratos Zod (`@inventa/contracts`) y Migraciones de Base de Datos
1.1. Crear esquemas Zod e interfaces DTO en `Shared/contracts/src/facturacion/` (`tributario-colombia.schema.ts`, `underwriting-b2b.schema.ts`, `dian-radian.schema.ts`) y extender `cliente.schema.ts`, `cotizacion-b2b.schema.ts`, `factura.schema.ts`, `cartera.schema.ts`, `producto.schema.ts` y `auditoria.catalogo.ts`.  
1.2. Escribir los scripts SQL aditivos `013`, `014`, `015` y `016` en `Docs/database/cambios/`, actualizar `INVENTA_COMPLETO_WORKBENCH.sql`, registrarlos en `Backend/packages/database/src/tenancy/aprovisionador.ts` y actualizar los esquemas Drizzle en `Backend/packages/database/src/schema/`.

### Fase 2: Servicios de Dominio Puro en `@inventa/core` (Cero Infraestructura)
2.1. Implementar `ValidadorNitDian` (algoritmo Módulo 11 DIAN con pesos `[3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]` + soporte explícito de Sandbox para los 3 NITs semilla).  
2.2. Implementar `MotorTributarioColombia` (cálculo por línea de IVA `0%, 5%, 19%` y cálculo de ReteFuente, ReteIVA y ReteICA según perfil RUT del comprador y emisor).  
2.3. Implementar `MotorScoringUnderwritingB2B` (ponderación `40% externo + 25% interno + 25% capacidad + 10% antigüedad` + *Knock-out rule* por mora activa > 60 días o score crítico).  
2.4. Implementar `MaquinaEstadosRadian` (`030 → 032 → 033` o `034` tras 3 días hábiles colombianos, marcando `esTituloValor = true`).  
2.5. Implementar `LiquidadorMoraYUsuraColombia` (interés diario moratorio solo sobre `saldoCapital` con techo `1.5 × IBC`, bloqueo automático de cupo a `$0` desde día +1 de mora, edades de cartera `0-30, 31-60, 61-90, +90` y conteo de 20 días calendario Ley 2157).

### Fase 3: Puertos y Adaptadores Sandbox/Mock (`@inventa/platform`)
3.1. Definir en `core` los puertos `ICentralRiesgoGateway`, `IFacturacionElectronicaGateway` e `IPagareElectronicoGateway`.  
3.2. Implementar `MockCentralRiesgoAdapter` con los 3 escenarios exactos (`900111111-0` Score 890 AAA, `900222222-6` Score 640 Riesgo Medio, `900333333-1` Score 380 Reportado > 60d).  
3.3. Implementar `MockDianService` con validación de NIT/cuadre matemático, códigos reales (`00 - Validado` vs errores de rechazo DIAN), cálculo real **SHA-384 del CUFE** con `crypto.subtle.digest('SHA-384', ...)` y cadena QR oficial DIAN.  
3.4. Implementar `MockPagareElectronicoAdapter` con generación de pagaré desmaterializado y hash SHA-256 de firma electrónica.

### Fase 4: Casos de Uso, Repositorios Drizzle, Composition Root y Endpoints API (`/ventas`)
4.1. Implementar repositorios Drizzle (`drizzle-solicitud-credito-b2b.repository.ts`, `drizzle-factura-electronica.repository.ts`) y extender `drizzle-cliente.repository.ts`, `drizzle-cotizacion-b2b.repository.ts`, `drizzle-factura.repository.ts` y `drizzle-cartera.repository.ts`.  
4.2. Implementar y conectar en `container.ts` los nuevos casos de uso y extender los existentes (`CrearCotizacionB2BUseCase`, `FacturarCotizacionB2BUseCase`, `RegistrarAbonoCreditoUseCase`), garantizando auditoría obligatoria `IAuditor` en toda mutación.  
4.3. Exponer los nuevos endpoints protegidos por JWT + RBAC en `facturacion.routes.ts` (`/ventas`):
  * `POST /ventas/clientes/validar-nit` — Validación y cálculo de DV Módulo 11.
  * `POST /ventas/clientes/:id/underwriting` — Solicitud formal con Habeas Data, documentos, consulta Central de Riesgo y Scoring.
  * `POST /ventas/solicitudes-credito/:id/firmar-pagare` — Firma electrónica simulada del pagaré y activación de cupo.
  * `GET /ventas/facturas/:id/dian` y `POST /ventas/facturas/:id/dian/reintentar` — Representación electrónica DIAN, CUFE y QR.
  * `POST /ventas/facturas/:id/radian/eventos` — Emisión de eventos `030`, `032`, `033` y evaluación automática/bajo demanda de `034` (Aceptación tácita).
  * `POST /ventas/creditos-b2b/:id/aviso-ley2157` — Generación del Aviso Previo de Reporte (20 días calendario).
  * `POST /ventas/creditos-b2b/:id/simular-tiempo` — Simulador interactivo de demo (`+35 días` / `+5 días hábiles` / `restaurar`).
4.4. Actualizar `demo.seed.ts` para sembrar las 3 empresas semilla (`900111111-0`, `900222222-6`, `900333333-1`) con sus perfiles fiscales listas para usar al abrir la app.

### Fase 5: Reorganización de Vistas y UI B2B en Next.js 16 (`Frontend/`)
5.1. Reorganizar `Frontend/src/features/vendedor-b2b/components/` en subcarpetas limpias (`layout/`, `terminal/`, `cotizaciones/`, `historial/`, `empresas/`, `riesgo/`, `dian/`, `cartera/`, `demo/`, `shared/`) manteniendo *barrel exports* compatibles.  
5.2. Crear las vistas de ruta dedicada `/vendedor-b2b/cotizaciones` y `/vendedor-b2b/historial` y actualizar `vendedor-b2b.navigation.config.ts` para navegación directa desde cualquier pantalla.  
5.3. Integrar en la Terminal Comercial (`/vendedor-b2b`): formulario RUT con validación DV en vivo + perfil fiscal, selector de tarifas IVA y vista previa en vivo de IVA + ReteFuente/ReteIVA/ReteICA + Neto a pagar, y bloqueo visual inmediato si el cliente tiene mora >= 1 día.  
5.4. Integrar en Mis Empresas (`/vendedor-b2b/empresas` y `/vendedor-b2b/empresas/[id]`): modal de Underwriting completo (Habeas Data + documentos + Central de Riesgo + Scoring + Pagaré), barra de Edades de Cartera (*Aging*), modal de pago con cruce de retenciones, estado Ley 2157 y el **Panel de Demostración Interactiva ("Simular paso del tiempo +35 días")**.  
5.5. Integrar en Facturación/Historial (`/vendedor-b2b/historial` y `/vendedor-b2b/cotizaciones`): modal de **Representación Gráfica Factura Electrónica DIAN** (CUFE SHA-384 + código QR con `qrcode-generator`) y **Consola de Eventos RADIAN (`030 → 032 → 033 / 034`)**.

### Fase 6: Pruebas Automatizadas, Escenarios `.http` y Documentación Técnica
6.1. Ejecutar suite completa `deno task test`, `deno task check`, `deno task lint` en `Backend/` y `npm run build` en `Frontend/`.  
6.2. Crear `Http/33-b2b-colombia-dian-radian-cartera.http` con todos los casos de prueba ejecutables.  
6.3. Actualizar `CLAUDE.md` y documentación técnica conforme a la Regla 7 de `GEMINI.md`.

### Fase 7 (Cierre Obligatorio): Entregable `GUIA_PRUEBAS_Y_EXPOSICION_B2B.md`
7.1. Al finalizar el 100% del código y su verificación técnica, crear en la raíz del proyecto `GUIA_PRUEBAS_Y_EXPOSICION_B2B.md` con checklist técnico verificable en UI y BD, guion cronometrado de exposición en vivo (3 a 5 minutos) y respuestas técnicas para preguntas difíciles de jurados/evaluadores.  
7.2. Registrar este entregable en **su propio commit atómico independiente** (`docs(b2b): agregar guía técnica de pruebas y guion de exposición en vivo`).

---

## 5. Instrucciones y Reglas Estrictas de Desarrollo (Compromiso de Cumplimiento)

Reglas que el equipo sigue en todas las fases:

### 5.1 Reglas Legales y de Negocio Colombianas
1. **Dígito de Verificación DIAN (Módulo 11):** Cálculo exacto con vector de primos `[3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]` de derecha a izquierda.
   * *NITs de demostración:* `900111111-0`, `900222222-6` y `900333333-1` tienen su DV real. No existe ninguna excepción en el validador.
2. **Motor Tributario (RUT):** Cálculo exacto por línea de IVA (`0%`, `5%`, `19%`) y retenciones (`ReteFuente`, `ReteIVA`, `ReteICA`) cruzando el perfil fiscal del comprador (Gran Contribuyente, Responsable de IVA, Autorretenedor, Régimen Simple) contra el perfil del emisor.
3. **Underwriting, Habeas Data y Knock-out Rule:** Ningún estudio de crédito B2B procede sin la autorización del **representante legal** (nombre, cédula, correo y soporte firmado) y referencias de RUT y Cámara de Comercio. La IP guardada es la del equipo que registra, no prueba quién autorizó. Un reporte con mora activa > 60 días (`900333333-1`) dispara *Knock-out rule* inmediata sin excepciones.
4. **CUFE Criptográfico Real (SHA-384) y RADIAN:** El CUFE nunca será un string aleatorio; se generará concatenando los campos reglamentarios de la DIAN y aplicando `SHA-384` real (96 hex chars). La máquina RADIAN exige `030 → 032 → (031 reclamo | 033 | 034 tras ≥ 3 días hábiles sin reclamo)`, con festivos colombianos y hora de Bogotá. 030–033 los emite el comprador; 034 el vendedor.
5. **Prohibición de Anatocismo, Cero Interés sobre Impuestos (política de la empresa) y Tope de Usura:** Los intereses moratorios se liquidarán **única y exclusivamente sobre `saldoCapital`** (no sobre intereses previos —art. 886 C.Co.— y, por política conservadora de la empresa, tampoco sobre el IVA), convirtiendo exponencialmente la tasa efectiva anual $i_{\text{diaria}} = (1 + i_{\text{EA}})^{1/365} - 1$ y garantizando $i_{\text{EA}} \le 1.5 \times \text{IBC}$ (límite legal de usura Superfinanciera).
6. **Bloqueo Inmediato Día +1 y Ley 2157:** Con `diasMora >= 1` en cualquier obligación vigente, el cupo disponible efectivo cae automáticamente a **`$0 COP`** bloqueando nuevos pedidos/cotizaciones a crédito en backend y frontend. Ninguna obligación podrá marcarse como "Habilitada para reporte en centrales" sin haber emitido el **Aviso Previo Ley 2157** y transcurrido **20 días calendario**.

### 5.2 Reglas Técnicas No Negociables de Inventa
1. **Inviolabilidad de `core` (ADR-0001):** Cero imports de Drizzle, SQL, Hono o librerías externas en `Backend/packages/core`.
2. **Manejo de Errores con `Result<T, DomainError>`:** Ninguna regla de negocio lanzará `throw`; todas retornarán `Result.fail(new DomainError(...))`.
3. **Patrón Adaptador y Composition Root:** Ningún controlador instanciará servicios ni repositorios; todo se inyectará vía `createContainer` en `packages/composition`.
4. **Validación Doble (Frontend + Zod en Frontera API) y Auditoría (`IAuditor`):** Todo payload externo pasará por `@inventa/contracts` y toda mutación registrará `{ antes, despues }` en `logs_auditoria`.
5. **Cero Regresiones:** Las ventas mostrador POS B2C, turnos de caja, triggers MySQL append-only y los tests unitarios actuales seguirán pasando al 100%.

### 5.3 Regla de Git y Commits Atómicos (Estricta y Obligatoria)
* **Máxima granularidad atómica:** Realizar la **mayor cantidad de commits atómicos posibles** durante toda la implementación — un commit independiente por cada micro-tarea, archivo clave de contratos, migración SQL individual, servicio de dominio, adaptador mock, caso de uso, repositorio, controlador, componente de vista o archivo de pruebas completado.
* **Prohibición de commits masivos:** **Nunca** agrupar múltiples módulos, capas completas o fases enteras en un solo commit gigante.
* **Verificación previa a cada commit:** Antes de ejecutar cada `git commit`, verificar que el código afectado compile y funcione sin romper el tipado ni las pruebas existentes (`deno task check` / `deno test` en Backend o compilación TypeScript en Frontend según corresponda).
* **Estándar Conventional Commits en español:** Todos los mensajes seguirán el formato `<tipo>(<alcance>): <descripción clara en infinitivo>`, usando `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`. Ejemplos de secuencia atómica obligatoria:
  * `docs(b2b): agregar plan de implementación y reglas de negocio`
  * `feat(contracts): agregar esquemas zod de perfil tributario y tarifas iva`
  * `feat(contracts): agregar esquemas zod de underwriting, habeas data y pagaré`
  * `feat(contracts): agregar esquemas zod de facturación electrónica dian y radian`
  * `feat(db): agregar migración 013 de perfil tributario y tarifas iva`
  * `feat(db): agregar migración 014 de solicitudes underwriting y pagarés`
  * `feat(db): agregar migración 015 de facturación electrónica dian y eventos radian`
  * `feat(db): agregar migración 016 de cartera, mora sobre capital y ley 2157`
  * `feat(b2b): agregar validador de dígito de verificación NIT módulo 11`
  * `feat(b2b): implementar motor tributario colombia para iva y retenciones`
  * `feat(riesgo): implementar matriz de scoring ponderado y knock-out rule`
  * `feat(radian): implementar máquina de estados 030, 032, 033 y 034 título valor`
  * `feat(cartera): implementar liquidador de mora sobre capital, tope usura y ley 2157`
  * `feat(riesgo): implementar MockCentralRiesgoAdapter con los 3 NITs semilla`
  * `feat(dian): implementar cálculo real de CUFE en SHA-384 en MockDianService`
  * `feat(cartera): implementar bloqueo automático de cupo por mora día +1`
  * `refactor(front-b2b): organizar estructura de componentes y rutas dedicadas`
  * `feat(front-b2b): agregar representación gráfica DIAN con QR y consola RADIAN`
  * `feat(front-b2b): agregar panel interactivo para simular paso del tiempo (+35 días)`
  * `test(b2b): agregar pruebas unitarias y guion http de verificación integral`
  * `docs(b2b): agregar guía técnica de pruebas y guion de exposición en vivo`

---

## 6. Guion de Pruebas de Verificación (End-to-End en Vista B2B)

Una vez implementadas las fases, validaremos el módulo completo siguiendo este guion en vivo desde la interfaz `/vendedor-b2b`:

1. **Prueba 1 — Validación Módulo 11 y Perfiles Fiscales RUT:**
   * Intentar registrar un cliente B2B con NIT `900555444-9` (DV erróneo) → El formulario y la API bloquean el registro e informan el DV correcto calculado por Módulo 11.
   * Registrar/seleccionar un cliente **Gran Contribuyente** vs uno de **Régimen Simple** → Agregar productos con IVA `0%`, `5%` y `19%` en la Terminal B2B y verificar que el desglose recalcula automáticamente Base, IVA, ReteFuente, ReteIVA, ReteICA y Neto a Pagar.
2. **Prueba 2 — Underwriting, Habeas Data y Central de Riesgo (3 NITs Semilla):**
   * Intentar enviar solicitud de crédito sin marcar Habeas Data → Bloqueado.
   * Evaluar **`900111111-0` (Triple A):** Verifica Score `890`, 0 mora, scoring ponderado alto, aprobación automática a **60 días** y firma de Pagaré Electrónico.
   * Evaluar **`900222222-6` (Riesgo Medio):** Verifica Score `640`, aprobación condicionada al **50% del cupo** y plazo **30 días**.
   * Evaluar **`900333333-1` (Reportado):** Verifica Score `380` (>60 días mora), disparo de *Knock-out rule*, cupo `$0` y permiso exclusivo para pago por transferencia/contado.
3. **Prueba 3 — Facturación Electrónica Mock DIAN y Eventos RADIAN:**
   * Cotizar, avalar y facturar a crédito al cliente aprobado → Verificar estado `00 - Validado por DIAN`, **CUFE SHA-384 de 96 caracteres** y abrir la **Representación Gráfica con código QR**.
   * En la consola RADIAN de la factura: intentar emitir `033` sin `030` → Rechazado por máquina de estados. Emitir `030` (Acuse) → `032` (Recibo de mercancía) → `033` (Aceptación expresa) o simular `+5 días hábiles` para `034` (Aceptación tácita) y verificar sello **Título Valor**.
4. **Prueba 4 — Cartera, Cruce de Retenciones y Demo en Vivo (+35 días):**
   * Sobre una factura a crédito vigente, pulsar en el Panel Demo **"Simular paso del tiempo (+35 días sobre vencimiento)"**:
     1. Verificar que la obligación pasa inmediatamente a **En Mora** y se clasifica en el rango de edad correspondiente (`31-60 días`).
     2. Verificar que los **intereses de mora** se calculan únicamente sobre el `subtotal` (capital sin IVA) y nunca superan la tasa de usura (`1.5 × IBC`).
     3. Ir al Catálogo B2B e intentar crear una nueva cotización a crédito para ese cliente → Verificar ** cupo disponible = `$0`** y bloqueo automático desde día +1 de mora.
     4. Emitir/verificar el **Aviso Previo Ley 2157** con su contador de 20 días calendario.
     5. Registrar pago cruzando **retenciones practicadas** + efectivo → Verificar liberación de mora, reactivación del cupo y registro inmutable en `abonos_credito_b2b`.

---

## 7. Entregable Final Obligatorio: `GUIA_PRUEBAS_Y_EXPOSICION_B2B.md`

Al concluir toda la codificación y la verificación automatizada, se creará en la raíz del repositorio el documento **`GUIA_PRUEBAS_Y_EXPOSICION_B2B.md`** (en su propio commit atómico independiente) con tres secciones obligatorias:

1. **Guía paso a paso de pruebas técnicas (Checklist de verificación):**
   * Comandos exactos para levantar MySQL, Backend (`deno task dev-api`), Frontend (`npm run dev`) y cargar los datos semilla (`NITs de prueba` y parámetros de tasas IBC/Usura).
   * Pasos exactos para probar cada módulo: validación NIT Módulo 11, motor de IVA/retenciones, los 3 escenarios de crédito (`900111111-0`, `900222222-6`, `900333333-1`), emisión electrónica con CUFE SHA-384, eventos RADIAN `030/032/033/034`, simulación de mora `+35 días` y bloqueo automático de cupo.
   * Resultado exacto esperado (**visual en pantalla** y **consultas SQL de verificación en base de datos**) para confirmar cada prueba.
2. **Guion en vivo para la exposición (Paso a paso en pantalla de 3 a 5 minutos):**
   * Secuencia exacta de clics, rutas y valores a digitar durante la sustentación para lograr una demostración fluida sin tiempos muertos.
   * Qué explicar en voz alta en cada paso: justificación del *Adapter Pattern*, validación previa DIAN y CUFE SHA-384, conversión jurídica en **Título Valor** vía RADIAN, y protección financiera del flujo de caja mediante bloqueo día `+1`, cero anatocismo y preaviso **Ley 2157**.
3. **Preguntas difíciles de jurados/evaluadores y cómo responderlas:**
   * Respuestas cortas, sólidas y técnicamente rigurosas para preguntas críticas de sustentación (p. ej. *"¿Por qué usan un Mock y no la DIAN real?"*, *"¿Qué cambiaría exactamente para pasar a producción mañana?"*, *"¿Cómo garantizan legal y matemáticamente no cobrar intereses sobre impuestos ni incurrir en anatocismo o usura?"*, *"¿Qué impide alterar eventos RADIAN o abonos históricos en la BD?"*).
