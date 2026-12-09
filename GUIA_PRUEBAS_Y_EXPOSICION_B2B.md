# GUÍA TÉCNICA DE PRUEBAS Y GUION DE EXPOSICIÓN EN VIVO — MÓDULO B2B COLOMBIA (INVENTA ERP)

> **Propósito:** manual de verificación extremo a extremo (UI + API + MySQL) y guion de 4 minutos para sustentar el módulo B2B: motor tributario, estudio de crédito (Underwriting), facturación electrónica DIAN (CUFE SHA-384), eventos RADIAN y cartera (mora, usura y Ley 2157).
>
> **Versión corregida (dic. 2026).** Cambios frente a la versión anterior: NITs de demo con DV real, el IVA solo sale del catálogo, la tarifa ICA es del emisor, el Habeas Data y el pagaré los otorga el representante legal, existe el evento RADIAN 031 (Reclamo), los eventos RADIAN son 100% inmutables, los días hábiles usan festivos de Colombia y hora de Bogotá, y el simulador de tiempo está apagado por defecto.

---

## 1. Guía paso a paso de pruebas técnicas

### 1.1 Arranque del entorno

1. **Aplicar la migración nueva a tu base local** (las empresas nuevas ya la reciben automáticamente):
   ```sql
   -- En MySQL Workbench, sobre la base operativa (inventa o inventa_emp_<id>)
   SOURCE Docs/database/cambios/017-correcciones-b2b-fiscal-radian-underwriting.sql;
   ```
2. **Configurar el `.env` del backend** (ver `Backend/.env.example`, sección *Módulo B2B Colombia*). Para la exposición:
   ```dotenv
   B2B_SANDBOX_SIMULADOR_ACTIVO=true   # solo para demos; en producción debe quedar en false
   B2B_IBC_EA_PCT=19                   # IBC certificado vigente (usura = 1,5 × IBC)
   EMISOR_TARIFA_ICA_POR_MIL=9.66      # tarifa ICA de TU empresa según actividad y municipio
   ```
3. **Semillas, backend y frontend:**
   ```powershell
   cd Backend; deno task seed:central; deno task seed:dev; deno task seed:demo
   deno task dev-api          # http://localhost:8017
   cd ../Frontend; npm run dev  # http://localhost:3000
   ```
4. **Credenciales de prueba:** Vendedor B2B `vendedor.b2b@inventa.local`, Admin de Sucursal `admin.norte@inventa.local`, Super Admin `superadmin@inventa.local` (contraseñas en `Backend/.env`).
5. **NITs de demostración (todos con DV real Módulo 11):**

   | NIT | Empresa demo | Central de riesgo simulada | Resultado esperado |
   | :--- | :--- | :--- | :--- |
   | `900111111-0` | Grupo Industrial Triple A Colombia S.A.S. | Score 890 (AAA), 0 mora, Gran Contribuyente | Aprobación automática (100% cupo · 60 días) |
   | `900222222-6` | Comercializadora Andina del Centro Ltda. | Score 640 (BBB), mora histórica leve | Aprobación condicionada (50% cupo · 30 días) |
   | `900333333-1` | Inversiones del Sur en Reestructuración S.A.S. | Score 380 (E), mora activa > 60 días | Knock-out: cupo $0, solo contado |

---

### 1.2 Checklist módulo por módulo

#### Prueba A — NIT (Módulo 11 DIAN) y perfil fiscal
- **Pantalla `/vendedor-b2b` → `+ Nuevo cliente`:**
  1. Escribir `800197268-9` → alerta de DV inválido y sugerencia `800197268-4`.
  2. Probar `900111111-1` (el NIT "viejo" del guion) → **también se rechaza**: ya no hay excepciones.
  3. Perfil fiscal: *Régimen de renta* (ordinario/simple), *Gran contribuyente*, *Responsable de IVA*, *Autorretenedor* y *Agente retenedor de ICA*. **La tarifa ICA no se pide**: es de tu empresa.
  4. El tipo de documento solo admite **NIT o CC** (el RUT es un registro, no un documento).
- **SQL:**
  ```sql
  SELECT numero_documento, digito_verificacion, gran_contribuyente, responsable_iva,
         regimen_tributario, agente_retenedor_ica
  FROM clientes WHERE tipo_cliente = 'B2B' ORDER BY created_at DESC LIMIT 5;
  ```

#### Prueba B — Motor tributario (IVA 0/5/19 + retenciones)
- Seleccionar **Triple A (`900111111-0`)** y agregar productos hasta superar 27 UVT. **Ojo:** en el catálogo demo todos los productos están al 19%; para mostrar 0% y 5% primero cambia la tarifa de IVA de algunos productos (p. ej. leche 0%, café 5%).
- **Esperado:** el desglose muestra IVA por tarifa, `ReteFuente 2,5%`, `ReteIVA 15%` (comprador Gran Contribuyente) y `ReteICA` con la **tarifa del emisor** (porque Triple A es agente retenedor de ICA). El *neto a pagar* es una **estimación**: lo confirma el certificado de retención.
- **Coherencia:** la vista previa y el backend usan **la misma función** (`calcularDesgloseTributarioColombia` en `@inventa/contracts`) y la misma configuración (`GET /ventas/parametros-fiscales`).
- **Seguridad:** la tarifa de IVA **no viaja en el request**; el backend la toma del catálogo. Si una tarifa cambia entre cotizar y facturar, la facturación se rechaza y pide recotizar.

#### Prueba C — Estudio de crédito (Underwriting), Habeas Data y pagaré
- **Pantalla `/vendedor-b2b/empresas` → `Estudio de crédito`** sobre `900222222-6`:
  1. Diligenciar el **representante legal** (nombre, **cédula**, correo) y la referencia de la **autorización firmada**. Si pones el NIT en lugar de la cédula, se rechaza.
  2. Marcar la confirmación de Habeas Data y ejecutar → *Aprobación condicionada*.
  3. **El cupo aún no está activo.** Firmar el pagaré: el firmante es el mismo representante (no editable); OTP en Sandbox = cualquier 4–6 dígitos distinto de `0000`.
  4. Repetir con `900333333-1` → knock-out, cupo $0.
- **Ya no existe** "Soltar crédito"/"Solicitud manual": el único camino para pedir crédito es el estudio.
- **Super Admin:** solo puede aprobar si hay estudio, **no hubo knock-out**, el **pagaré está firmado** y el cupo **no supera la capacidad calculada**. El interruptor "crédito habilitado" solo suspende o reactiva un crédito ya aprobado.
- **SQL:**
  ```sql
  SELECT decision, cupo_otorgado, representante_legal_nombre, representante_legal_documento,
         habeas_data_soporte_ref, habeas_data_ip AS ip_de_registro, pagare_estado, pagare_firmado_documento
  FROM solicitudes_credito_b2b ORDER BY created_at DESC;
  ```

#### Prueba D — DIAN (CUFE SHA-384 + QR) y RADIAN
1. Cotizar a crédito con una empresa con cupo (p. ej. Andina tras la Prueba C) → se avala (se **revalida** mora y cupo). **Ojo con los datos demo:** el vendedor está en *Sede Centro* y `admin.norte` es de *Sede Norte*, así que esa cotización solo la puede avalar el **Super Admin** (o crea un admin para Sede Centro) → el vendedor factura en `/vendedor-b2b/cotizaciones` (se **revalida** otra vez).
2. Abrir la representación gráfica: `DIAN 00: Validado (simulado)`, CUFE de 96 caracteres y QR.
3. Consola RADIAN (los botones dicen **"Simular"** porque 030/031/032/033 los emite el comprador):
   - `032` sin `030` → rechazado por orden.
   - `030` → `032` → intentar `034` → rechazado (0 días hábiles).
   - Variante **reclamo**: `031` con motivo → la factura **nunca** llega a título valor.
   - Variante **aceptación**: `033`, o en el simulador `+5 días hábiles` → el vendedor registra `034` → **TÍTULO VALOR (simulado)**.
- **SQL:**
  ```sql
  SELECT codigo_evento, descripcion_evento, es_automatico_tacito, fecha_evento, observacion
  FROM eventos_radian ORDER BY fecha_evento;
  -- Intentar modificar un evento debe fallar:
  UPDATE eventos_radian SET observacion = 'x' LIMIT 1;  -- ERROR 1644: eventos inmutables
  ```

#### Prueba E — Simulador +35 días, mora, bloqueo día +1 y Ley 2157
> Requiere `B2B_SANDBOX_SIMULADOR_ACTIVO=true`. Si está apagado, el panel lo dice y la API responde `SIMULACION_SANDBOX_NO_PERMITIDA`.
1. En la ficha de la empresa → *Simulador de tiempo (solo demo)* → **+35 días**: el reloj se adelanta para **todas** las obligaciones del cliente.
2. **Esperado:** rango `31-60 días`, interés de mora solo sobre el capital (tasa ≤ 1,5 × IBC configurado), cupo efectivo **$0**.
3. **Aviso Ley 2157** (solo procede con mora) → contador de 20 días calendario.
4. Intentar cotizar, avalar o facturar a crédito → `CLIENTE_BLOQUEADO_POR_MORA`.
5. **Restaurar** vuelve el reloj a la hora real; los eventos RADIAN registrados se conservan (son inmutables).
- **SQL:**
  ```sql
  SELECT id_credito, capital_inicial, impuestos_factura, saldo, saldo_capital,
         tasa_ibc_ea_referencia, dias_simulados_offset, aviso_ley2157_estado
  FROM creditos_b2b;
  ```

---

## 2. Guion en vivo (4 minutos)

> Dos pestañas: vendedor en `/vendedor-b2b` y admin en `/admin-sucursal/facturacion/cotizaciones`.

**0:00–0:50 · NIT y motor tributario.** Mostrar el DV inválido, seleccionar Triple A y armar un carrito con 0/5/19%.
> *"Cada NIT se valida con el Módulo 11 de la DIAN, sin excepciones. El IVA sale del catálogo, nunca de lo que mande la pantalla. Las retenciones las practica el comprador según su perfil y la tarifa ICA es la de nuestra empresa; por eso el neto es una estimación que confirma el certificado de retención. La pantalla y el backend usan la misma función, así que no pueden mostrar cifras distintas."*

**0:50–1:55 · Estudio de crédito.** Representante legal + autorización firmada → dictamen → firma del pagaré por el representante.
> *"La autorización de Habeas Data la da el representante legal de la empresa, no el vendedor: guardamos quién autorizó, su soporte firmado y la fecha. El cupo no se activa hasta que ese mismo representante firma el pagaré con su OTP. La matriz pondera 40% central de riesgo, 25% historial interno, 25% capacidad y 10% antigüedad, con reglas knock-out."*

**1:55–3:00 · DIAN y RADIAN.** Avalar, facturar, mostrar CUFE/QR y la consola RADIAN.
> *"El CUFE es un SHA-384 real de los campos que exige la DIAN. En RADIAN, el comprador acusa recibo (030), confirma la mercancía (032) y tiene 3 días hábiles —con festivos colombianos y hora de Bogotá— para reclamar (031) o aceptar (033). Si no dice nada, nosotros registramos la aceptación tácita (034) y la factura queda como título valor. Los eventos no se pueden modificar ni borrar."*

**3:00–4:00 · Cartera.** +35 días, mora, cupo $0, Ley 2157.
> *"Desde el día 1 de mora el cupo efectivo es $0, y lo revalidamos al cotizar, al avalar y al facturar. El interés de mora se calcula sobre el capital, con la tasa diaria equivalente y nunca por encima de la usura del periodo, que se configura cada mes. Antes de reportar en centrales enviamos el aviso de la Ley 2157 y esperamos 20 días calendario. El simulador es solo de demo y viene apagado."*

---

## 3. Preguntas difíciles y respuestas

1. **¿Por qué un Mock y no la DIAN o Datacrédito reales?** Requieren certificado digital, resolución de facturación y contratos. El dominio (Módulo 11, CUFE SHA-384, RADIAN, mora) es real y está detrás de puertos (`IFacturacionElectronicaGateway`, `ICentralRiesgoGateway`, `IPagareElectronicoGateway`). Pasar a producción = un adaptador nuevo en `packages/platform` y una línea en `container.ts`.
2. **¿Qué falta para producción?** Adaptadores reales, firma del XML, numeración con resolución DIAN (rango autorizado), envío real del OTP y de la autorización de Habeas Data al correo del representante, y apagar el simulador.
3. **¿Prohíbe la ley cobrar mora sobre el IVA?** No hay una prohibición expresa; es una **política conservadora** de la empresa. Lo que sí es legal: no cobrar interés sobre interés (art. 886 C.Co.) y no superar la usura (1,5 × IBC).
4. **¿Y si alguien manda IVA 0% desde Postman?** El campo ya no existe en el contrato y el backend toma la tarifa del catálogo.
5. **¿Cómo saben que el Habeas Data lo autorizó el cliente y no el vendedor?** Se guarda el representante legal (nombre, cédula, correo) y el soporte firmado; la IP es solo la del equipo que registró y así se rotula. El pagaré lo firma la misma cédula, si no, se rechaza.
6. **¿Pueden alterar un evento RADIAN o un abono?** No: triggers `BEFORE UPDATE/DELETE` lo impiden (migración 017 cerró el hueco que dejaba mover fechas). El simulador usa un reloj simulado, no reescribe fechas.
7. **¿Por qué no se acepta el 034 apenas llega la mercancía?** Art. 773 C.Co. / Res. DIAN 085 de 2022: el comprador tiene 3 días hábiles desde el 032 para reclamar (031) o aceptar (033). Solo después, sin reclamo, procede el 034.
8. **¿Qué pasa con las retenciones al pagar?** El abono registra por separado efectivo y retenciones certificadas; ambos amortizan el saldo. Primero se cubren intereses de mora y luego capital (art. 1653 C.C.).
