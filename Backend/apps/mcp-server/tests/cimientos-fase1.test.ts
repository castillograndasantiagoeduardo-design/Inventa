import { assertEquals } from 'jsr:@std/assert@^1';
import { Result } from '@inventa/shared-kernel';
import {
  FechaBogotaUtils,
  ProductoAmbiguoError,
  SucursalAmbiguaError,
} from '@inventa/core';
import {
  ajustarStockMcpSchema,
  consultaStockMcpSchema,
  PERMISSIONS,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import {
  ajustarStockTool,
  crearProductoTool,
  derivarShapeDesdeSchema,
  generarJsonSchemaDesdeZod,
  presentMcpResult,
  resolverProducto,
  resolverSucursal,
  type McpSessionContext,
} from '../src/index.ts';
import { GeminiAsistenteService } from '../../../packages/platform/src/asistente/gemini-asistente.service.ts';

function crearSesion(esGlobal = true, sucursalId: number | null = 1, permitidas?: number[]): McpSessionContext {
  return {
    usuarioId: '11111111-1111-1111-1111-111111111111',
    rolId: esGlobal ? 1 : 2,
    sucursalId,
    sucursalesPermitidas: esGlobal ? undefined : (permitidas ?? (sucursalId ? [sucursalId] : [])),
    esGlobal,
    permisos: [PERMISSIONS.MCP_CONSULTAR],
    sessionId: 'test-session',
    actor: {
      usuarioId: '11111111-1111-1111-1111-111111111111',
      ip: null,
      permisos: [PERMISSIONS.MCP_CONSULTAR],
    },
    createdAt: new Date(),
  };
}

// ─── 1. Utilidad Única de Rango de Fechas en America/Bogota ──────────────────

Deno.test('FechaBogotaUtils.resolverRangoFlexible: resuelve hoy, ayer, últimos N días y personalizado en zona Bogotá', () => {
  // 2026-10-20 a las 03:00 UTC son las 22:00 del 2026-10-19 en Bogotá (UTC-5)
  const instanteNocturno = new Date('2026-10-20T03:00:00.000Z');
  assertEquals(FechaBogotaUtils.formatearFechaBogota(instanteNocturno), '2026-10-19');

  const hoyRes = FechaBogotaUtils.resolverRangoFlexible({ periodo: 'hoy', ahora: instanteNocturno });
  assertEquals(hoyRes.isSuccess, true);
  assertEquals(hoyRes.value.desdeStr, '2026-10-19');
  assertEquals(hoyRes.value.hastaStr, '2026-10-19');
  assertEquals(hoyRes.value.dias, 1);

  const ayerRes = FechaBogotaUtils.resolverRangoFlexible({ periodo: 'ayer', ahora: instanteNocturno });
  assertEquals(ayerRes.isSuccess, true);
  assertEquals(ayerRes.value.desdeStr, '2026-10-18');
  assertEquals(ayerRes.value.hastaStr, '2026-10-18');

  const ultimos15Res = FechaBogotaUtils.resolverRangoFlexible({
    periodo: 'últimos 15 días',
    ahora: instanteNocturno,
  });
  assertEquals(ultimos15Res.isSuccess, true);
  assertEquals(ultimos15Res.value.desdeStr, '2026-10-05');
  assertEquals(ultimos15Res.value.hastaStr, '2026-10-19');
  assertEquals(ultimos15Res.value.dias, 15);

  // Rango inválido (desde > hasta)
  const invalidoRes = FechaBogotaUtils.resolverRangoFlexible({
    periodo: 'personalizado',
    fechaInicio: '2026-10-25',
    fechaFin: '2026-10-10',
  });
  assertEquals(invalidoRes.isFailure, true);
  assertEquals(invalidoRes.error.code, 'RANGO_FECHAS_INVALIDO');
});

// ─── 2. Resolvedores Reutilizables: resolverSucursal y resolverProducto ──────

Deno.test('resolverSucursal: resuelve por ID o nombre sin tildes, detecta ambigüedad y no encontrado', async () => {
  const container = {
    administracion: {
      listarSucursales: {
        execute: () =>
          Promise.resolve(
            Result.ok([
              { id: 1, nombre: 'Sede Principal Bogotá', isActive: true },
              { id: 2, nombre: 'Sucursal Norte', isActive: true },
              { id: 3, nombre: 'Sucursal Norte Express', isActive: true },
              { id: 4, nombre: 'Sucursal Medellín', isActive: true },
            ]),
          ),
      },
    },
  } as unknown as AppContainer;

  const sesion = crearSesion(true);

  // 1. Por nombre ignorando tildes y mayúsculas ("sucursal medellin")
  const resMedellin = await resolverSucursal('SUcursal medellin', container, sesion);
  assertEquals(resMedellin.isSuccess, true);
  assertEquals(resMedellin.value.id, 4);

  // 2. Match exacto de núcleo ("sucursal norte" coincide exacto con "Sucursal Norte")
  const resNorteExacto = await resolverSucursal('sucursal norte', container, sesion);
  assertEquals(resNorteExacto.isSuccess, true);
  assertEquals(resNorteExacto.value.id, 2);

  // 3. Ambigüedad cuando el término parcial ("nort") coincide con varias sedes
  const resAmbigua = await resolverSucursal('nort', container, sesion);
  assertEquals(resAmbigua.isFailure, true);
  assertEquals(resAmbigua.error instanceof SucursalAmbiguaError, true);
  assertEquals((resAmbigua.error as SucursalAmbiguaError).candidatos.length, 2);

  // 4. Cero coincidencias -> SUCURSAL_NO_ENCONTRADA
  const resNoExiste = await resolverSucursal('Cali Sur', container, sesion);
  assertEquals(resNoExiste.isFailure, true);
  assertEquals(resNoExiste.error.code, 'SUCURSAL_NO_ENCONTRADA');
});

Deno.test('resolverProducto: resuelve por SKU o nombre, falla en cero coincidencias o ambigüedad', async () => {
  const catalogo = [
    { id: '11111111-2222-3333-4444-555555555551', sku: 'TAL-001', nombre: 'Taladro Percutor 500W', precioVenta: 200, isActive: true },
    { id: '11111111-2222-3333-4444-555555555552', sku: 'TAL-002', nombre: 'Taladro Inalámbrico 20V', precioVenta: 320, isActive: true },
  ];

  const container = {
    inventario: {
      listarProductos: {
        execute: (req: { texto?: string }) => {
          const q = (req.texto ?? '').toLowerCase();
          const filtrados = catalogo.filter(
            (p) => p.sku.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q),
          );
          return Promise.resolve(
            Result.ok({ items: filtrados, total: filtrados.length, page: 1, limit: 50, totalPages: 1 }),
          );
        },
      },
    },
  } as unknown as AppContainer;

  const sesion = crearSesion(true);

  // 1. SKU exacto
  const porSku = await resolverProducto({ sku: 'tal-001' }, container, sesion);
  assertEquals(porSku.isSuccess, true);
  assertEquals(porSku.value.id, '11111111-2222-3333-4444-555555555551');

  // 2. Nombre ambiguo ("Taladro") -> ProductoAmbiguoError con 2 candidatos
  const ambiguo = await resolverProducto('Taladro', container, sesion);
  assertEquals(ambiguo.isFailure, true);
  assertEquals(ambiguo.error instanceof ProductoAmbiguoError, true);
  assertEquals((ambiguo.error as ProductoAmbiguoError).candidatos.length, 2);

  // 3. Inexistente -> PRODUCTO_NO_ENCONTRADO
  const inexistente = await resolverProducto('Motosierra Industrial', container, sesion);
  assertEquals(inexistente.isFailure, true);
  assertEquals(inexistente.error.code, 'PRODUCTO_NO_ENCONTRADO');
});

// ─── 3. JSON Schema desde Zod, sanitizador recursivo Gemini y confirmación ───

Deno.test('generarJsonSchemaDesdeZod y sanitizarSchemaParaGemini: productoId es string (UUID) y limpia keywords no soportadas', () => {
  const schemaAjustar = generarJsonSchemaDesdeZod(ajustarStockMcpSchema);
  assertEquals(schemaAjustar?.type, 'object');
  // Antes la heurística errónea por nombre "Id" declaraba productoId como number; ahora es string con format uuid
  assertEquals(schemaAjustar?.properties?.['productoId']?.type, 'string');
  assertEquals(schemaAjustar?.properties?.['productoId']?.format, 'uuid');
  assertEquals(schemaAjustar?.properties?.['cantidad']?.type, 'integer');
  assertEquals(schemaAjustar?.properties?.['tipo']?.enum, ['ajuste_entrada', 'ajuste_salida']);

  // Derivación automática de shape desde schema con .refine()
  const shapeDerivado = derivarShapeDesdeSchema(consultaStockMcpSchema);
  assertEquals('sku' in shapeDerivado, true);
  assertEquals('sucursal' in shapeDerivado, true);

  // Confirmación en tools de escritura
  assertEquals(crearProductoTool.requiereConfirmacion, true);
  assertEquals(ajustarStockTool.requiereConfirmacion, true);

  // Sanitizador recursivo en GeminiAsistenteService
  const service = new GeminiAsistenteService({ apiKey: 'dummy' });
  const sucio = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    additionalProperties: false,
    properties: {
      productoId: {
        type: 'string',
        default: 'abc',
        $ref: '#/definitions/id',
        description: 'UUID del producto',
      },
      sucursal: {
        anyOf: [{ type: 'string' }, { type: 'number' }],
        description: 'Nombre o ID de sede',
      },
    },
    required: ['productoId'],
  };

  const limpio = service.sanitizarSchemaParaGemini(sucio) as any;
  assertEquals('$schema' in limpio, false);
  assertEquals('additionalProperties' in limpio, false);
  assertEquals('default' in limpio.properties.productoId, false);
  assertEquals('$ref' in limpio.properties.productoId, false);
  assertEquals(limpio.properties.productoId.type, 'string');
  assertEquals('anyOf' in limpio.properties.sucursal, false);
  assertEquals(limpio.properties.sucursal.type, 'string');
});

// ─── 4. Presenter: data estructurado y textoParaModelo compacto ──────────────

Deno.test('presentMcpResult: devuelve data estructurado y trunca textoParaModelo en listas largas', () => {
  const filas = Array.from({ length: 25 }, (_, i) => ({
    sku: `SKU-${i + 1}`,
    nombre: `Producto ${i + 1}`,
    stockActual: i * 3,
  }));

  const res = presentMcpResult(
    Result.ok(filas),
    (items) => items.map((it) => `- **${it.nombre}** (${it.sku}): ${it.stockActual} uds`).join('\n'),
    {
      tipo: 'tabla',
      titulo: 'Inventario de Sucursal Norte',
      columnas: [
        { key: 'sku', label: 'SKU', format: 'codigo' },
        { key: 'nombre', label: 'Producto', format: 'texto' },
        { key: 'stockActual', label: 'Stock', format: 'numero', align: 'right' },
      ],
      filas,
      metadatos: {
        sucursalResuelta: { id: 2, nombre: 'Sucursal Norte' },
        totalRegistros: 25,
      },
    },
    5, // maxFilasModelo = 5
  );

  assertEquals(Boolean(res.isError), false);
  assertEquals(res.data?.tipo, 'tabla');
  assertEquals(res.data?.filas?.length, 25);
  assertEquals(res.data?.metadatos?.sucursalResuelta?.nombre, 'Sucursal Norte');
  assertEquals(
    res.textoParaModelo.includes('... y 20 más; el detalle completo se muestra al usuario en pantalla.'),
    true,
  );
});
