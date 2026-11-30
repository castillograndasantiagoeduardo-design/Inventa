import { z } from 'zod';

export interface GeminiCompatibleJsonSchema {
  type?: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  properties?: Record<string, GeminiCompatibleJsonSchema>;
  required?: string[];
  enum?: string[];
  items?: GeminiCompatibleJsonSchema;
  nullable?: boolean;
  format?: string;
}

/**
 * Desenvuelve recursivamente capas de ZodEffects (.refine, .transform, .preprocess)
 * hasta encontrar el ZodObject subyacente, o null si no es un objeto.
 */
export function extraerZodObjectSubyacente(
  schema?: z.ZodTypeAny,
): z.ZodObject<any, any, any> | null {
  if (!schema) return null;
  let actual: any = schema;
  let salvaguarda = 0;

  while (actual && actual._def && salvaguarda < 15) {
    salvaguarda++;
    const typeName = actual._def.typeName;
    if (typeName === 'ZodObject') {
      return actual as z.ZodObject<any, any, any>;
    }
    if (typeName === 'ZodEffects' && actual._def.schema) {
      actual = actual._def.schema;
      continue;
    }
    if ((typeName === 'ZodOptional' || typeName === 'ZodNullable' || typeName === 'ZodDefault') && actual._def.innerType) {
      actual = actual._def.innerType;
      continue;
    }
    if (typeName === 'ZodPipeline' && actual._def.in) {
      actual = actual._def.in;
      continue;
    }
    break;
  }

  return null;
}

/**
 * Deriva automáticamente el `shape` (Record<string, z.ZodTypeAny>) a partir de un `schema` Zod.
 * Permite registrar la Tool en el SDK de MCP sin duplicar la definición de campos en cada archivo.
 */
export function derivarShapeDesdeSchema(
  schema?: z.ZodTypeAny,
  shapeFallback?: Record<string, z.ZodTypeAny>,
): Record<string, z.ZodTypeAny> {
  if (shapeFallback && Object.keys(shapeFallback).length > 0) {
    return shapeFallback;
  }
  const zodObj = extraerZodObjectSubyacente(schema);
  if (!zodObj) return {};
  const rawShape = typeof zodObj._def.shape === 'function' ? zodObj._def.shape() : zodObj.shape;
  return (rawShape as Record<string, z.ZodTypeAny>) ?? {};
}

/**
 * Inspecciona un nodo Zod de campo para convertirlo a un nodo JSON Schema limpio y 100% compatible con Gemini.
 * Solo emite las claves permitidas por Gemini: type, properties, required, enum, description, items, nullable, format.
 */
function convertirNodoZodAGeminiSchema(zodNode: z.ZodTypeAny): {
  schema: GeminiCompatibleJsonSchema;
  esOpcional: boolean;
} {
  let actual: any = zodNode;
  let esOpcional = false;
  let esNullable = false;
  let descripcion: string | undefined = actual?.description ?? actual?._def?.description;
  let salvaguarda = 0;

  while (actual && actual._def && salvaguarda < 20) {
    salvaguarda++;
    if (!descripcion && (actual.description || actual._def.description)) {
      descripcion = actual.description || actual._def.description;
    }

    const typeName: string | undefined = actual._def.typeName;
    if (typeName === 'ZodOptional' || typeName === 'ZodDefault') {
      esOpcional = true;
      actual = actual._def.innerType;
      continue;
    }
    if (typeName === 'ZodNullable') {
      esNullable = true;
      actual = actual._def.innerType;
      continue;
    }
    if (typeName === 'ZodEffects') {
      actual = actual._def.schema;
      continue;
    }
    if (typeName === 'ZodBranded' || typeName === 'ZodReadonly' || typeName === 'ZodCatch') {
      actual = actual._def.innerType ?? actual._def.type;
      continue;
    }
    if (typeName === 'ZodPipeline') {
      actual = actual._def.out ?? actual._def.in;
      continue;
    }
    break;
  }

  const typeName: string | undefined = actual?._def?.typeName;
  const nodo: GeminiCompatibleJsonSchema = {};

  if (descripcion) {
    nodo.description = descripcion;
  }
  if (esNullable) {
    nodo.nullable = true;
  }

  switch (typeName) {
    case 'ZodString': {
      nodo.type = 'string';
      const checks: Array<{ kind: string }> = actual._def.checks ?? [];
      if (checks.some((c) => c.kind === 'uuid')) {
        nodo.format = 'uuid';
      } else if (checks.some((c) => c.kind === 'datetime')) {
        nodo.format = 'date-time';
      }
      break;
    }

    case 'ZodNumber': {
      const checks: Array<{ kind: string }> = actual._def.checks ?? [];
      const esEntero = checks.some((c) => c.kind === 'int');
      nodo.type = esEntero ? 'integer' : 'number';
      break;
    }

    case 'ZodBoolean': {
      nodo.type = 'boolean';
      break;
    }

    case 'ZodEnum': {
      nodo.type = 'string';
      const valores: unknown[] = actual._def.values ?? [];
      nodo.enum = valores.map((v) => String(v));
      break;
    }

    case 'ZodNativeEnum': {
      nodo.type = 'string';
      const valores = Object.values(actual._def.values ?? {}).filter((v) => typeof v === 'string') as string[];
      if (valores.length > 0) {
        nodo.enum = valores;
      }
      break;
    }

    case 'ZodLiteral': {
      const val = actual._def.value;
      if (typeof val === 'number') {
        nodo.type = Number.isInteger(val) ? 'integer' : 'number';
      } else if (typeof val === 'boolean') {
        nodo.type = 'boolean';
      } else {
        nodo.type = 'string';
        if (val !== undefined && val !== null) {
          nodo.enum = [String(val)];
        }
      }
      break;
    }

    case 'ZodArray': {
      nodo.type = 'array';
      const itemType = actual._def.type;
      if (itemType) {
        nodo.items = convertirNodoZodAGeminiSchema(itemType).schema;
      } else {
        nodo.items = { type: 'string' };
      }
      break;
    }

    case 'ZodObject': {
      const subSchema = generarJsonSchemaDesdeZod(actual);
      if (subSchema) {
        nodo.type = 'object';
        if (subSchema.properties) nodo.properties = subSchema.properties;
        if (subSchema.required && subSchema.required.length > 0) nodo.required = subSchema.required;
      } else {
        nodo.type = 'object';
      }
      break;
    }

    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': {
      // Gemini FunctionDeclaration no soporta anyOf/oneOf: si la unión incluye string (ej. sucursal: string | number),
      // la exponemos como 'string' (y z.coerce / el resolvedor acepta tanto "1" como "Sucursal Norte").
      const options: z.ZodTypeAny[] = actual._def.options ?? [];
      const subSchemas = options.map((opt) => convertirNodoZodAGeminiSchema(opt).schema);
      const tipos = subSchemas.map((s) => s.type);
      if (tipos.includes('string')) {
        nodo.type = 'string';
      } else if (tipos.includes('number')) {
        nodo.type = 'number';
      } else if (tipos.includes('integer')) {
        nodo.type = 'integer';
      } else if (tipos.includes('boolean')) {
        nodo.type = 'boolean';
      } else {
        nodo.type = 'string';
      }
      break;
    }

    default: {
      nodo.type = 'string';
      break;
    }
  }

  return { schema: nodo, esOpcional };
}

/**
 * Genera un JSON Schema compatible con Gemini directamente desde el esquema Zod de una Tool,
 * sin heurísticas por nombre de campo (por lo que `productoId: z.string().uuid()` es siempre `string` y nunca `number`).
 */
export function generarJsonSchemaDesdeZod(
  schema?: z.ZodTypeAny,
  shapeFallback?: Record<string, z.ZodTypeAny>,
): GeminiCompatibleJsonSchema | undefined {
  const shape = derivarShapeDesdeSchema(schema, shapeFallback);
  const entries = Object.entries(shape);
  if (entries.length === 0 && !schema) {
    return undefined;
  }

  const properties: Record<string, GeminiCompatibleJsonSchema> = {};
  const required: string[] = [];

  for (const [key, fieldZod] of entries) {
    const { schema: propSchema, esOpcional } = convertirNodoZodAGeminiSchema(fieldZod);
    properties[key] = propSchema;
    if (!esOpcional) {
      required.push(key);
    }
  }

  const result: GeminiCompatibleJsonSchema = {
    type: 'object',
    properties,
  };

  if (required.length > 0) {
    result.required = required;
  }

  return result;
}
