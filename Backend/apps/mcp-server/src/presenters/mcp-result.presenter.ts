import { DomainError, Result } from '@inventa/shared-kernel';

export type McpStructuredDataType =
  | 'tabla'
  | 'metricas'
  | 'lista'
  | 'ranking'
  | 'comparacion';

export interface McpStructuredColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  format?: 'texto' | 'numero' | 'moneda' | 'porcentaje' | 'codigo' | 'fecha' | 'estado';
  esFinanciero?: boolean;
}

export interface McpStructuredMetricItem {
  key: string;
  label: string;
  valor: string | number;
  format?: 'numero' | 'moneda' | 'porcentaje' | 'texto';
  esFinanciero?: boolean;
  detalle?: string;
}

export interface McpStructuredMetadata {
  sucursalResuelta?: {
    id: number | 'todas';
    nombre: string;
  };
  rango?: {
    desde?: string;
    hasta?: string;
    etiqueta?: string;
  };
  orden?: string;
  totalRegistros?: number;
  filtrosAplicados?: Record<string, unknown>;
  candidatosAmbiguedad?: Array<{
    id: string | number;
    nombre: string;
    codigo?: string;
  }>;
}

export interface McpStructuredData {
  tipo: McpStructuredDataType;
  titulo?: string;
  resumen?: string;
  columnas?: McpStructuredColumn[];
  filas?: Array<Record<string, unknown>>;
  metricas?: McpStructuredMetricItem[];
  comparacion?: {
    izquierda: { titulo: string; metricas: McpStructuredMetricItem[] };
    derecha: { titulo: string; metricas: McpStructuredMetricItem[] };
  };
  metadatos?: McpStructuredMetadata;
}

export interface McpPresenterResponse {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
  /** Datos estructurados para renderizado rico en la UI del asistente */
  data?: McpStructuredData;
  /**
   * Texto compacto optimizado para el contexto del LLM (resumen + máximo N filas),
   * evitando inflar tokens de Gemini con listas extensas.
   */
  textoParaModelo: string;
}

export const MAX_FILAS_TEXTO_MODELO_POR_DEFECTO = 10;

/**
 * Construye una versión compacta del resultado (resumen + máximo `maxFilas` elementos)
 * indicando "y X más; el detalle completo se muestra al usuario en pantalla" cuando la lista excede el tope.
 */
export function construirTextoCompactoParaModelo(
  textoCompleto: string,
  data?: McpStructuredData,
  valorCrudo?: unknown,
  maxFilas: number = MAX_FILAS_TEXTO_MODELO_POR_DEFECTO,
): string {
  // 1. Si hay `data.filas` y supera `maxFilas`, armamos resumen compacto desde `data`
  if (data?.filas && data.filas.length > maxFilas) {
    const total = data.metadatos?.totalRegistros ?? data.filas.length;
    const restantes = Math.max(0, total - maxFilas);
    const muestra = data.filas.slice(0, maxFilas);
    const encabezado = data.titulo ? `### ${data.titulo}` : '### Resultado de la consulta';
    const resumenMeta: string[] = [];

    if (data.metadatos?.sucursalResuelta) {
      resumenMeta.push(`Sucursal: ${data.metadatos.sucursalResuelta.nombre}`);
    }
    if (data.metadatos?.rango?.desde || data.metadatos?.rango?.etiqueta) {
      const r = data.metadatos.rango;
      resumenMeta.push(
        `Rango: ${r.etiqueta ?? `${r.desde ?? ''} a ${r.hasta ?? ''}`.trim()}`,
      );
    }
    if (data.resumen) {
      resumenMeta.push(data.resumen);
    }

    const lineasMuestra = muestra.map((fila, idx) => {
      const pares = Object.entries(fila)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
        .join(' | ');
      return `${idx + 1}. ${pares}`;
    });

    return [
      encabezado,
      ...(resumenMeta.length > 0 ? [resumenMeta.join(' · ')] : []),
      `Total de registros: ${total}`,
      ...lineasMuestra,
      `... y ${restantes} más; el detalle completo se muestra al usuario en pantalla.`,
    ].join('\n');
  }

  // 2. Si el valor crudo es un arreglo largo o tiene una propiedad de lista larga y no vino `data.filas`
  const listaDetectada: unknown[] | null = Array.isArray(valorCrudo)
    ? valorCrudo
    : typeof valorCrudo === 'object' && valorCrudo !== null
    ? (Object.values(valorCrudo as Record<string, unknown>).find((v) => Array.isArray(v) && v.length > maxFilas) as
        | unknown[]
        | undefined) ?? null
    : null;

  if (listaDetectada && listaDetectada.length > maxFilas) {
    const total = listaDetectada.length;
    const restantes = total - maxFilas;
    // Si el texto completo está separado por bloques de ítems ("\n- **" o líneas), truncamos de forma limpia
    const bloques = textoCompleto.split(/\n(?=- \*\*)/);
    if (bloques.length > maxFilas + 1) {
      const conservados = bloques.slice(0, maxFilas + 1).join('\n');
      return `${conservados.trim()}\n\n... y ${restantes} más; el detalle completo se muestra al usuario en pantalla.`;
    }

    const muestra = listaDetectada.slice(0, maxFilas).map((item, idx) =>
      `${idx + 1}. ${typeof item === 'object' ? JSON.stringify(item) : String(item)}`
    );
    const primeraLinea = textoCompleto.split('\n')[0] || 'Resumen de resultados:';
    return [
      primeraLinea,
      `Total de registros: ${total}`,
      ...muestra,
      `... y ${restantes} más; el detalle completo se muestra al usuario en pantalla.`,
    ].join('\n');
  }

  // 3. Si el texto tiene demasiadas líneas (> 45 líneas), truncar conservando las primeras líneas
  const lineas = textoCompleto.split('\n');
  const maxLineas = maxFilas * 4 + 6;
  if (lineas.length > maxLineas) {
    const restantes = lineas.length - maxLineas;
    return `${lineas.slice(0, maxLineas).join('\n').trim()}\n... y ${restantes} líneas más; el detalle completo se muestra al usuario en pantalla.`;
  }

  return textoCompleto;
}

/**
 * Infiere una estructura `McpStructuredData` básica cuando la Tool no proporcionó un `estructurador` explícito,
 * garantizando que `data` siempre esté disponible en respuestas exitosas estructuradas.
 */
function inferirEstructuraBasica(val: unknown): McpStructuredData | undefined {
  if (val === null || val === undefined || typeof val !== 'object') {
    return undefined;
  }

  if (Array.isArray(val)) {
    const filas = val.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null);
    const muestra = filas[0] ?? {};
    const columnas: McpStructuredColumn[] = Object.keys(muestra).map((key) => ({
      key,
      label: key,
    }));
    return {
      tipo: 'tabla',
      columnas,
      filas,
      metadatos: {
        totalRegistros: filas.length,
      },
    };
  }

  const obj = val as Record<string, unknown>;
  const entradaArreglo = Object.entries(obj).find(([, v]) => Array.isArray(v));
  if (entradaArreglo) {
    const [, arr] = entradaArreglo;
    const filas = (arr as unknown[]).filter(
      (item): item is Record<string, unknown> => typeof item === 'object' && item !== null,
    );
    const muestra = filas[0] ?? {};
    const columnas: McpStructuredColumn[] = Object.keys(muestra).map((key) => ({
      key,
      label: key,
    }));
    return {
      tipo: 'tabla',
      columnas,
      filas,
      metadatos: {
        totalRegistros: typeof obj['totalAlertas'] === 'number' ? obj['totalAlertas'] : filas.length,
      },
    };
  }

  // Objeto plano de métricas
  const metricas: McpStructuredMetricItem[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number' || typeof v === 'string') {
      metricas.push({
        key: k,
        label: k,
        valor: v,
      });
    }
  }

  if (metricas.length > 0) {
    return {
      tipo: 'metricas',
      metricas,
    };
  }

  return undefined;
}

/**
 * Serializa de forma segura el resultado de un Caso de Uso (Result<T, DomainError>)
 * en un bloque de respuesta compatible con el estándar MCP (RF-SA-I8 / RF-SA-I12),
 * incluyendo `data` estructurado para la UI y `textoParaModelo` compacto para Gemini.
 */
export function presentMcpResult<T>(
  result: Result<T, DomainError>,
  formateadorPersonalizado?: (valor: T) => string,
  dataPersonalizada?: McpStructuredData,
  maxFilasModelo: number = MAX_FILAS_TEXTO_MODELO_POR_DEFECTO,
): McpPresenterResponse {
  if (result.isSuccess) {
    const val = result.value;

    if (val === undefined || val === null) {
      const textoVacio = 'Operación completada exitosamente.';
      return {
        content: [{ type: 'text', text: textoVacio }],
        textoParaModelo: textoVacio,
      };
    }

    let textoCompleto: string;
    if (formateadorPersonalizado) {
      textoCompleto = formateadorPersonalizado(val);
    } else if (typeof val === 'string') {
      textoCompleto = val;
    } else {
      textoCompleto = JSON.stringify(val, null, 2);
    }

    const data = dataPersonalizada ?? inferirEstructuraBasica(val);
    const textoParaModelo = construirTextoCompactoParaModelo(
      textoCompleto,
      data,
      val,
      maxFilasModelo,
    );

    return {
      content: [{ type: 'text', text: textoCompleto }],
      ...(data ? { data } : {}),
      textoParaModelo,
    };
  }

  // Manejo de Fallos (isFailure): Respuestas limpias y seguras (RF-SA-I12)
  const error = result.error as DomainError & {
    candidatos?: Array<{ id: string | number; nombre: string; sku?: string }>;
  };
  let mensajeSeguro = error.message;
  let dataError: McpStructuredData | undefined = undefined;

  switch (error.code) {
    case 'PERMISO_DENEGADO':
    case 'SUCURSAL_FUERA_DE_ALCANCE':
      mensajeSeguro = 'No cuentas con los permisos necesarios para consultar u operar sobre esta información.';
      break;
    case 'TOKEN_INVALIDO':
    case 'USUARIO_INACTIVO':
      mensajeSeguro = 'Tu sesión conversacional no es válida o ha expirado. Por favor, inicia sesión de nuevo.';
      break;
    case 'PRODUCTO_NO_ENCONTRADO':
      mensajeSeguro = 'No se encontró ningún producto con los criterios especificados.';
      break;
    case 'SUCURSAL_NO_ENCONTRADA':
      mensajeSeguro = 'La sucursal especificada no existe en el sistema.';
      break;
    case 'STOCK_INSUFICIENTE':
      mensajeSeguro = 'El inventario disponible es insuficiente para cubrir la cantidad solicitada.';
      break;
    case 'SUCURSAL_AMBIGUA':
    case 'PRODUCTO_AMBIGUO':
      mensajeSeguro = error.message;
      if (Array.isArray(error.candidatos) && error.candidatos.length > 0) {
        dataError = {
          tipo: 'lista',
          titulo: error.code === 'SUCURSAL_AMBIGUA' ? 'Selecciona una sucursal' : 'Selecciona un producto',
          resumen: error.message,
          filas: error.candidatos.map((c) => ({
            id: c.id,
            nombre: c.nombre,
            ...(c.sku ? { sku: c.sku } : {}),
          })),
          metadatos: {
            totalRegistros: error.candidatos.length,
            candidatosAmbiguedad: error.candidatos.map((c) => ({
              id: c.id,
              nombre: c.nombre,
              ...(c.sku ? { codigo: c.sku } : {}),
            })),
          },
        };
      }
      break;
    default:
      mensajeSeguro = error.message || 'Ocurrió un error al procesar la solicitud en el servidor.';
      break;
  }

  return {
    isError: true,
    content: [{ type: 'text', text: mensajeSeguro }],
    ...(dataError ? { data: dataError } : {}),
    textoParaModelo: mensajeSeguro,
  };
}
