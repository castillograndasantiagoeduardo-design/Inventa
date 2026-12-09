import { assertEquals } from 'jsr:@std/assert';
import { createFacturacionRoutes } from '../../../../apps/api/src/routes/facturacion.routes.ts';
import { AppContainer } from '@inventa/composition';
import { Result } from '@inventa/shared-kernel';
import { PermisoDenegadoError } from '../../src/modules/autenticacion/domain/errors/AutenticacionErrors.ts';
import {
    FacturacionSinTurnoAbiertoError,
    RolNoAutorizadoCrearClienteB2BError,
} from '../../src/modules/facturacion/domain/errors/FacturacionErrors.ts';
import { TurnoCaja } from '../../src/modules/facturacion/domain/entities/TurnoCaja.ts';
import { Factura } from '../../src/modules/facturacion/domain/entities/Factura.ts';
import { PERMISSIONS } from '@inventa/contracts';

const ROLES_PERMISOS = {
    cajero: [
        PERMISSIONS.INVENTARIO_LEER,
        PERMISSIONS.FACTURACION_CONSULTAR,
        PERMISSIONS.FACTURACION_FACTURAR,
        PERMISSIONS.FACTURACION_GESTIONAR_CLIENTES,
        PERMISSIONS.FACTURACION_ABRIR_TURNO,
        PERMISSIONS.FACTURACION_ALERTAR_ADMIN,
        PERMISSIONS.MCP_CONSULTAR,
    ],
    vendedorB2b: [
        PERMISSIONS.INVENTARIO_LEER,
        PERMISSIONS.FACTURACION_CONSULTAR,
        PERMISSIONS.FACTURACION_GESTIONAR_CLIENTES,
        PERMISSIONS.FACTURACION_COTIZAR_B2B,
        PERMISSIONS.FACTURACION_VENDER_B2B,
        PERMISSIONS.FACTURACION_ALERTAR_ADMIN,
        PERMISSIONS.FACTURACION_AVISAR_PAGO_CREDITO,
        PERMISSIONS.MCP_CONSULTAR,
    ],
    adminSucursal: [
        PERMISSIONS.INVENTARIO_LEER,
        PERMISSIONS.INVENTARIO_ESCRIBIR,
        PERMISSIONS.FACTURACION_CONSULTAR,
        PERMISSIONS.FACTURACION_FACTURAR,
        PERMISSIONS.FACTURACION_GESTIONAR_CLIENTES,
        PERMISSIONS.FACTURACION_ABRIR_TURNO,
        PERMISSIONS.FACTURACION_COTIZAR_B2B,
        PERMISSIONS.FACTURACION_AVALAR_COTIZACION_B2B,
        PERMISSIONS.FACTURACION_VENDER_B2B,
        PERMISSIONS.FACTURACION_ALERTAR_ADMIN,
        PERMISSIONS.FACTURACION_REGISTRAR_ABONO_CREDITO,
        PERMISSIONS.FACTURACION_ANULAR,
        PERMISSIONS.FACTURACION_DEVOLUCION,
        PERMISSIONS.ADMIN_VER_METRICAS_SUCURSAL,
    ],
    superAdmin: Object.values(PERMISSIONS),
};

function makeFacturaMock(id = 'fac-1', consecutivo = 1): Factura {
    return new Factura(
        id,
        consecutivo,
        crypto.randomUUID(),
        'usr-1',
        1,
        'turno-1',
        10000,
        1900,
        11900,
        'emitida',
        null,
        new Date(),
        [],
        [],
    );
}

function crearMockContainer(cajeroTieneTurno = true): AppContainer {
    return {
        autenticacion: {
            validarPermiso: {
                execute: (req: { accessToken: string; permisoRequerido?: string }) => {
                    let permisos: readonly string[] = [];
                    let usuarioId = 'usr-anon';
                    let rolId = 0;

                    if (req.accessToken === 'token-cajero') {
                        permisos = ROLES_PERMISOS.cajero;
                        usuarioId = cajeroTieneTurno ? 'usr-cajero-con-turno' : 'usr-cajero-sin-turno';
                        rolId = 3;
                    } else if (req.accessToken === 'token-vendedor-b2b') {
                        permisos = ROLES_PERMISOS.vendedorB2b;
                        usuarioId = 'usr-vendedor-1';
                        rolId = 4;
                    } else if (req.accessToken === 'token-admin-sucursal') {
                        permisos = ROLES_PERMISOS.adminSucursal;
                        usuarioId = 'usr-admin-1';
                        rolId = 2;
                    } else if (req.accessToken === 'token-super-admin') {
                        permisos = ROLES_PERMISOS.superAdmin;
                        usuarioId = 'usr-super-1';
                        rolId = 1;
                    } else {
                        return Promise.resolve(Result.fail(new PermisoDenegadoError('unauthorized')));
                    }

                    if (req.permisoRequerido && !permisos.includes(req.permisoRequerido)) {
                        return Promise.resolve(Result.fail(new PermisoDenegadoError(req.permisoRequerido)));
                    }

                    return Promise.resolve(
                        Result.ok({
                            usuarioId,
                            rolId,
                            permisos: [...permisos],
                        }),
                    );
                },
            },
        },
        facturacion: {
            abrirTurnoCaja: {
                execute: (req: { fondoInicial: number; actor: { usuarioId: string } }) =>
                    Promise.resolve(
                        Result.ok(new TurnoCaja('turno-1', req.actor.usuarioId, 1, req.fondoInicial, new Date(), null)),
                    ),
            },
            cerrarTurnoCaja: {
                execute: (req: { turnoId: string; fondoFinal: number }) =>
                    Promise.resolve(
                        Result.ok(new TurnoCaja(req.turnoId, 'usr-1', 1, 50000, new Date(), new Date(), req.fondoFinal, 0)),
                    ),
            },
            obtenerTurnoActual: {
                execute: () =>
                    Promise.resolve(Result.ok(new TurnoCaja('turno-1', 'usr-1', 1, 50000, new Date(), null))),
            },
            buscarClientes: { execute: () => Promise.resolve(Result.ok([])) },
            obtenerClientePorId: { execute: () => Promise.resolve(Result.ok({} as any)) },
            registrarCliente: {
                execute: (req: { tipoCliente?: string; actor?: { permisos?: string[] } }) => {
                    if (
                        req.tipoCliente === 'B2B' &&
                        Array.isArray(req.actor?.permisos) &&
                        !req.actor.permisos.includes(PERMISSIONS.FACTURACION_VENDER_B2B)
                    ) {
                        return Promise.resolve(Result.fail(new RolNoAutorizadoCrearClienteB2BError()));
                    }
                    return Promise.resolve(Result.ok({ cliente: {} as any, yaExistia: false }));
                },
            },
            actualizarCliente: { execute: () => Promise.resolve(Result.ok({} as any)) },
            crearFactura: {
                execute: (req: { actor: { usuarioId: string }; esB2B?: boolean }) => {
                    if (req.actor.usuarioId === 'usr-cajero-sin-turno' && !req.esB2B) {
                        return Promise.resolve(Result.fail(new FacturacionSinTurnoAbiertoError()));
                    }
                    return Promise.resolve(Result.ok(makeFacturaMock()));
                },
            },
            listarFacturas: { execute: () => Promise.resolve(Result.ok([makeFacturaMock()])) },
            obtenerFacturaPorId: { execute: () => Promise.resolve(Result.ok(makeFacturaMock())) },
            emitirAlertaFacturacion: {
                execute: (req: { motivo: string }) =>
                    Promise.resolve(Result.ok({ id: 'alerta-1', motivo: req.motivo } as any)),
            },
            crearCotizacionB2B: {
                execute: () => Promise.resolve(Result.ok({ id: 'cot-1', estado: 'pendiente_aval' } as any)),
            },
            avalarCotizacionB2B: {
                execute: () => Promise.resolve(Result.ok({ id: 'cot-1', estado: 'aprobada' } as any)),
            },
            facturarCotizacionB2B: {
                execute: () => Promise.resolve(Result.ok({ cotizacion: { id: 'cot-1', estado: 'facturada', estadoPedido: 'en_proceso' }, factura: makeFacturaMock() } as any)),
            },
            decidirCreditoClienteB2B: {
                execute: () => Promise.resolve(Result.ok({ id: 'cli-1', creditoHabilitado: true } as any)),
            },
            evaluarUnderwritingCreditoB2B: {
                execute: () => Promise.resolve(Result.ok({ solicitud: { id: 'sol-1' }, cliente: { id: 'cli-1' }, creditoOperativoInmediato: false } as any)),
            },
            avisarPagoCredito: {
                execute: () => Promise.resolve(Result.ok({ id: 'aviso-1', estado: 'pendiente', monto: 200_000 } as any)),
            },
            registrarAbonoCredito: {
                execute: () => Promise.resolve(Result.ok({ abono: { id: 'abono-1' }, credito: { id: 'cred-1', saldo: 300_000 } } as any)),
            },
            resolverAvisoPago: {
                execute: () => Promise.resolve(Result.ok({ decision: 'confirmar', aviso: { id: 'aviso-1', estado: 'confirmado' } } as any)),
            },
        },
    } as unknown as AppContainer;
}

const payloadFacturaValida = {
    clienteId: '123e4567-e89b-12d3-a456-426614174000',
    items: [
        {
            productoId: '123e4567-e89b-12d3-a456-426614174001',
            cantidad: 1,
            precioUnitario: 10000,
            descuento: 0,
        },
    ],
    pagos: [
        {
            medioPago: 'efectivo',
            monto: 11900,
        },
    ],
};

// ─── 1. MATRIZ CAJERO ────────────────────────────────────────────────────────
Deno.test('Matriz Cajero: 201 en facturar mostrador con turno abierto', async () => {
    const app = createFacturacionRoutes(crearMockContainer(true));
    const res = await app.request('/facturas', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFacturaValida),
    });
    assertEquals(res.status, 201);
});

Deno.test('Matriz Cajero: 400 sin turno abierto en facturar mostrador', async () => {
    const app = createFacturacionRoutes(crearMockContainer(false));
    const res = await app.request('/facturas', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFacturaValida),
    });
    assertEquals(res.status, 400);
    const data = await res.json();
    assertEquals(data.error, 'FACTURACION_SIN_TURNO_ABIERTO');
});

Deno.test('Matriz Cajero: 403 Forbidden al intentar facturar B2B o crear empresa B2B', async () => {
    const app = createFacturacionRoutes(crearMockContainer(true));
    const resFacturaB2B = await app.request('/facturas/b2b', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFacturaValida),
    });
    assertEquals(resFacturaB2B.status, 403);

    const resCrearEmpresaB2B = await app.request('/clientes', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify({
            tipoDocumento: 'NIT',
            numeroDocumento: '900111222-1', // DV real Módulo 11
            nombreRazonSocial: 'Empresa Corporativa SAS',
            tipoCliente: 'B2B',
            telefono: '3101112233',
            direccion: 'Cra 10 # 20-30',
        }),
    });
    assertEquals(resCrearEmpresaB2B.status, 403);

    // El único camino al crédito es el estudio (underwriting); el cajero no puede iniciarlo.
    const resEstudioCredito = await app.request('/clientes/cli-1/underwriting', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify({ gananciaNetaMensual: 15_000_000, antiguedadEmpresaMeses: 24, plazoSolicitadoDias: 30 }),
    });
    assertEquals(resEstudioCredito.status, 403);
});

Deno.test('Matriz Cajero: 200 al cerrar su turno', async () => {
    const app = createFacturacionRoutes(crearMockContainer(true));
    const res = await app.request('/turnos/turno-1/cerrar', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fondoFinal: 60000 }),
    });
    assertEquals(res.status, 200);
});

Deno.test('Matriz Cajero: 201 al emitir alerta operativa al admin', async () => {
    const app = createFacturacionRoutes(crearMockContainer(true));
    const res = await app.request('/alertas', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-cajero', 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: 'Faltante de papel para impresora térmica' }),
    });
    assertEquals(res.status, 201);
});

// ─── 2. MATRIZ VENDEDOR B2B ──────────────────────────────────────────────────
Deno.test('Matriz Vendedor-B2B: 403 Forbidden al intentar facturar B2B directo sin aval (/facturas/b2b)', async () => {
    const app = createFacturacionRoutes(crearMockContainer());
    const res = await app.request('/facturas/b2b', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFacturaValida),
    });
    assertEquals(res.status, 403);
});

Deno.test('Matriz Vendedor-B2B: 201 al crear cotizacion B2B y 403 al intentar auto-avalarse', async () => {
    const app = createFacturacionRoutes(crearMockContainer());
    const resCot = await app.request('/cotizaciones-b2b', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({
            clienteId: payloadFacturaValida.clienteId,
            items: payloadFacturaValida.items,
        }),
    });
    assertEquals(resCot.status, 201);

    const resAval = await app.request('/cotizaciones-b2b/cot-1/avalar', {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b' },
    });
    assertEquals(resAval.status, 403);

    const resFacturarAvalada = await app.request('/cotizaciones-b2b/cot-1/facturar', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    });
    assertEquals(resFacturarAvalada.status, 201);
});

Deno.test('Matriz Credito B2B: solo Super-Admin puede aprobar credito (Admin-Sucursal y Vendedor reciben 403)', async () => {
    const app = createFacturacionRoutes(crearMockContainer());
    const body = JSON.stringify({ decision: 'aprobar', cupoAprobado: 5_000_000 });

    for (const token of ['token-vendedor-b2b', 'token-admin-sucursal', 'token-cajero']) {
        const res = await app.request('/clientes/cli-1/credito', {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body,
        });
        assertEquals(res.status, 403);
    }

    const resSuper = await app.request('/clientes/cli-1/credito', {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer token-super-admin', 'Content-Type': 'application/json' },
        body,
    });
    assertEquals(resSuper.status, 200);
});

Deno.test('Matriz Vendedor-B2B: 403 Forbidden al intentar facturar en mostrador (/facturas)', async () => {
    const app = createFacturacionRoutes(crearMockContainer());
    const res = await app.request('/facturas', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFacturaValida),
    });
    assertEquals(res.status, 403);
});

Deno.test('Matriz Vendedor-B2B: 403 Forbidden al abrir y cerrar turno', async () => {
    const app = createFacturacionRoutes(crearMockContainer());
    const resAbrir = await app.request('/turnos', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fondoInicial: 50000 }),
    });
    assertEquals(resAbrir.status, 403);

    const resCerrar = await app.request('/turnos/turno-1/cerrar', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fondoFinal: 50000 }),
    });
    assertEquals(resCerrar.status, 403);
});

// ─── 3. MATRIZ ADMIN-SUCURSAL Y SUPER-ADMIN ──────────────────────────────────
Deno.test('Matriz Admin-Sucursal y Super-Admin: acceso autorizado a facturacion mostrador y B2B', async () => {
    const app = createFacturacionRoutes(crearMockContainer());

    for (const token of ['token-admin-sucursal', 'token-super-admin']) {
        const resB2b = await app.request('/facturas/b2b', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payloadFacturaValida),
        });
        assertEquals(resB2b.status, 201);

        const resMostrador = await app.request('/facturas', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payloadFacturaValida),
        });
        assertEquals(resMostrador.status, 201);

        const resListar = await app.request('/facturas', {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` },
        });
        assertEquals(resListar.status, 200);
    }
});

// ─── 4. SEPARACIÓN DE FUNCIONES CARTERA B2B ─────────────────────────────────
Deno.test('Matriz Cartera B2B: vendedor avisa pago (201) pero recibe 403 al abonar o resolver; admin abona (201) y resuelve (200)', async () => {
    const app = createFacturacionRoutes(crearMockContainer());

    // La ruta vieja "solicitar-credito" (sin Habeas Data ni central de riesgo) ya no existe:
    // el único camino para pedir crédito es el estudio de Underwriting.
    const resSol = await app.request('/clientes/cli-1/solicitar-credito', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ gananciaNetaMensual: 15_000_000, antiguedadEmpresaMeses: 24, plazoCreditoDias: 30 }),
    });
    assertEquals(resSol.status, 404);

    const resAvisar = await app.request('/creditos-b2b/cred-1/avisar-pago', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ monto: 200_000, referencia: 'TRF-001' }),
    });
    assertEquals(resAvisar.status, 201);

    const resAbonoVend = await app.request('/creditos-b2b/cred-1/abonos', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ monto: 200_000 }),
    });
    assertEquals(resAbonoVend.status, 403);

    const resResolverVend = await app.request('/avisos-pago/aviso-1/resolver', {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer token-vendedor-b2b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'confirmar' }),
    });
    assertEquals(resResolverVend.status, 403);

    const resAbonoAdmin = await app.request('/creditos-b2b/cred-1/abonos', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer token-admin-sucursal', 'Content-Type': 'application/json' },
        body: JSON.stringify({ monto: 200_000 }),
    });
    assertEquals(resAbonoAdmin.status, 201);

    const resResolverAdmin = await app.request('/avisos-pago/aviso-1/resolver', {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer token-admin-sucursal', 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'confirmar' }),
    });
    assertEquals(resResolverAdmin.status, 200);
});
