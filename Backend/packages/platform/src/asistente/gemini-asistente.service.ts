import {
  GoogleGenerativeAI,
  type FunctionDeclaration,
  type FunctionDeclarationSchema,
  type Part,
  type Tool,
} from '@google/generative-ai';
import { DomainError, Result } from '@inventa/shared-kernel';
import type { ResultadoToolChatDTO } from '@inventa/contracts';
import {
  ErrorComunicacionAsistenteError,
  type IAsistenteService,
  type IMcpToolClient,
  type McpToolInfo,
  type PeticionAsistenteInput,
  type RespuestaAsistenteOutput,
  type ResultadoEjecucionToolMcp,
} from '@inventa/core';
import { McpHttpClient } from './mcp-http-client.ts';
import { construirSystemPromptAsistente } from './asistente-system-prompt.ts';

export interface GeminiModelResponseAdapter {
  candidates?: Array<{ content?: unknown }>;
  functionCalls(): Array<{ name: string; args?: unknown }> | undefined;
  text(): string;
}

export interface GeminiModelAdapter {
  generateContent(request: {
    contents: Array<{ role: string; parts: Part[] }>;
  }): Promise<{ response: GeminiModelResponseAdapter }>;
}

export type GeminiModelFactoryFn = (options: {
  model: string;
  systemInstruction: string;
  tools?: Tool[];
}) => GeminiModelAdapter;

export interface GeminiAsistenteConfig {
  apiKey?: string;
  modelName?: string;
  mcpServerUrl?: string;
  mcpToolClient?: IMcpToolClient;
  modelFactory?: GeminiModelFactoryFn;
  ahoraProvider?: () => Date;
}

export type McpToolDeclaration = McpToolInfo;

export type ToolExecutorFn = (
  toolName: string,
  args: Record<string, unknown>,
  tokenJwt: string,
) => Promise<string | ResultadoEjecucionToolMcp>;

export type ToolListerFn = (tokenJwt: string) => Promise<McpToolDeclaration[]>;

/**
 * GeminiAsistenteService — Orquestador de IA conversacional impulsado por Google Gemini (RF-SA-i1 / RF-SA-i2).
 *
 * Flujo de ejecución:
 *  1. Obtiene las Tools autorizadas para el usuario desde el cliente compartido MCP (falla explícitamente si hay error).
 *  2. Convierte los esquemas de las Tools a Function Declarations compatibles con Gemini.
 *  3. Inicia la conversación con el system prompt actualizado (con fecha actual en zona Bogotá) e historial.
 *  4. Si Gemini solicita una Tool con `requiereConfirmacion`, detiene la ejecución y devuelve `confirmacionPendiente`.
 *  5. Para Tools de lectura, envía únicamente `textoParaModelo` a Gemini y acumula `data` en `resultados`.
 */
export class GeminiAsistenteService implements IAsistenteService {
  private readonly apiKey?: string;
  private readonly modelName: string;
  private readonly mcpServerUrl: string;
  private readonly mcpToolClient: IMcpToolClient;
  private readonly customToolLister?: ToolListerFn;
  private readonly customToolExecutor?: ToolExecutorFn;
  private readonly modelFactory?: GeminiModelFactoryFn;
  private readonly ahoraProvider: () => Date;

  constructor(
    config: GeminiAsistenteConfig = {},
    customToolLister?: ToolListerFn,
    customToolExecutor?: ToolExecutorFn,
  ) {
    this.apiKey = config.apiKey ?? Deno.env.get('GEMINI_API_KEY');
    this.modelName = config.modelName ?? Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
    this.mcpServerUrl = config.mcpServerUrl ?? Deno.env.get('MCP_SERVER_URL') ?? 'http://localhost:3002';
    this.mcpToolClient = config.mcpToolClient ?? new McpHttpClient(this.mcpServerUrl);
    this.customToolLister = customToolLister;
    this.customToolExecutor = customToolExecutor;
    this.modelFactory = config.modelFactory;
    this.ahoraProvider = config.ahoraProvider ?? (() => new Date());
  }

  public async procesarMensaje(
    input: PeticionAsistenteInput,
  ): Promise<Result<RespuestaAsistenteOutput, DomainError>> {
    try {
      // 1. Obtener la lista de herramientas autorizadas (no devuelve [] en silencio ante fallos)
      const toolsResult = await this.obtenerToolsAutorizadas(input.tokenJwt);
      if (toolsResult.isFailure) {
        return Result.fail(toolsResult.error);
      }

      const tools = toolsResult.value;
      const toolsEjecutadas: string[] = [];
      const resultados: ResultadoToolChatDTO[] = [];

      // Si no hay API Key configurada (y no hay modelFactory de pruebas), responder con modo informativo
      if (!this.apiKey && !this.modelFactory) {
        const nombresTools = tools.map((t) => t.name).join(', ');
        return Result.ok({
          respuesta:
            `Hola, soy el Asistente IA de Inventa. Tu sesión está activa y tienes acceso a las siguientes herramientas MCP: [${nombresTools}]. ` +
            `Para procesar consultas en lenguaje natural con el modelo Gemini, configure la variable de entorno GEMINI_API_KEY.`,
          toolsEjecutadas: [],
        });
      }

      // 2. Mapear Tools de MCP a Function Declarations de Gemini
      // Gemini exige nombres compatibles con ^[a-zA-Z_][a-zA-Z0-9_]*$ (sin guiones)
      const mapNombreToGemini = (name: string) => name.replace(/-/g, '_');
      const geminiToToolMap = new Map<string, McpToolDeclaration>();
      for (const tool of tools) {
        geminiToToolMap.set(mapNombreToGemini(tool.name), tool);
      }

      const functionDeclarations: FunctionDeclaration[] = tools.map((t) => ({
        name: mapNombreToGemini(t.name),
        description: t.description,
        parameters: t.inputSchema
          ? (this.sanitizarSchemaParaGemini(t.inputSchema) as unknown as FunctionDeclarationSchema)
          : undefined,
      }));

      const modelTools: Tool[] | undefined = functionDeclarations.length > 0
        ? [{ functionDeclarations }]
        : undefined;

      const systemInstruction = construirSystemPromptAsistente(this.ahoraProvider());

      const model: GeminiModelAdapter = this.modelFactory
        ? this.modelFactory({
            model: this.modelName,
            systemInstruction,
            tools: modelTools,
          })
        : new GoogleGenerativeAI(this.apiKey!).getGenerativeModel({
            model: this.modelName,
            systemInstruction,
            tools: modelTools,
          });

      // 3. Formatear historial previo y mensaje actual del usuario
      const contents: Array<{
        role: string;
        parts: Array<Record<string, unknown>>;
      }> = [
        ...(input.historial || []).map((h) => ({
          role: h.rol === 'model' || h.rol === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.texto }],
        })),
        {
          role: 'user',
          parts: [{ text: input.mensaje }],
        },
      ];

      // 4. Enviar conversación al modelo
      let result = await model.generateContent({
        contents: contents as unknown as Array<{ role: string; parts: Part[] }>,
      });
      let candidate = result.response.candidates?.[0];
      let functionCalls = result.response.functionCalls();

      // 5. Bucle de ejecución de Function Calling (máximo 5 iteraciones de seguridad)
      let iteraciones = 0;
      while (functionCalls && functionCalls.length > 0 && iteraciones < 5) {
        iteraciones++;

        // Interceptar primero cualquier tool que requiera confirmación explícita de escritura
        for (const call of functionCalls) {
          const toolDef = geminiToToolMap.get(call.name);
          const mcpToolName = toolDef?.name ?? call.name.replace(/_/g, '-');
          if (toolDef?.requiereConfirmacion) {
            const toolArgs = ((call.args as Record<string, unknown>) ?? {});
            const resumen = this.construirResumenConfirmacion(mcpToolName, toolArgs);
            return Result.ok({
              respuesta:
                `Para continuar necesito tu confirmación para ejecutar **${mcpToolName}**: ${resumen}.`,
              toolsEjecutadas,
              ...(resultados.length > 0 ? { resultados } : {}),
              confirmacionPendiente: {
                tool: mcpToolName,
                argumentos: toolArgs,
                resumen,
              },
            });
          }
        }

        // Guardar el turno del modelo con sus functionCalls y firmas de razonamiento en la conversación
        if (candidate?.content) {
          contents.push(
            candidate.content as unknown as { role: string; parts: Array<Record<string, unknown>> },
          );
        }

        const functionResponseParts: Array<Record<string, unknown>> = [];

        for (const call of functionCalls) {
          const toolDef = geminiToToolMap.get(call.name);
          const mcpToolName = toolDef?.name ?? call.name.replace(/_/g, '-');
          toolsEjecutadas.push(mcpToolName);

          const toolArgs = ((call.args as Record<string, unknown>) ?? {});
          const ejecucion = await this.ejecutarTool(mcpToolName, toolArgs, input.tokenJwt);

          if (ejecucion.data) {
            resultados.push({
              tool: mcpToolName,
              data: ejecucion.data,
            });
          }

          functionResponseParts.push({
            functionResponse: {
              name: call.name,
              response: { resultado: ejecucion.textoParaModelo },
            },
          });
        }

        // Agregar la respuesta de las funciones como rol 'user' (estándar requerido por Gemini v1beta)
        contents.push({
          role: 'user',
          parts: functionResponseParts,
        });

        // Solicitar a Gemini la siguiente respuesta con el resultado compacto incorporado
        result = await model.generateContent({
          contents: contents as unknown as Array<{ role: string; parts: Part[] }>,
        });
        candidate = result.response.candidates?.[0];
        functionCalls = result.response.functionCalls();
      }

      const respuestaFinal = result.response.text();

      return Result.ok({
        respuesta: respuestaFinal,
        toolsEjecutadas,
        ...(resultados.length > 0 ? { resultados } : {}),
      });
    } catch (error: unknown) {
      console.error('[GEMINI-ASISTENTE-ERROR] Fallo al procesar mensaje con Gemini:', error);
      const errorMsg = error instanceof Error
        ? error.message
        : 'Error inesperado durante la comunicación con el modelo Gemini.';
      return Result.fail(new ErrorComunicacionAsistenteError(errorMsg));
    }
  }

  /**
   * Obtiene la lista de Tools autorizadas delegando al listador de pruebas o al cliente HTTP MCP compartido.
   * Si ocurre un error HTTP o de red, propaga un `ErrorComunicacionAsistenteError` en lugar de devolver `[]`.
   */
  private async obtenerToolsAutorizadas(
    tokenJwt: string,
  ): Promise<Result<McpToolDeclaration[], DomainError>> {
    if (this.customToolLister) {
      try {
        const tools = await this.customToolLister(tokenJwt);
        return Result.ok(tools);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        return Result.fail(
          new ErrorComunicacionAsistenteError(
            `No se pudo obtener el catálogo de herramientas MCP: ${msg}`,
          ),
        );
      }
    }

    return await this.mcpToolClient.listarTools(tokenJwt);
  }

  /**
   * Ejecuta una Tool específica delegando al ejecutor de pruebas o al cliente HTTP MCP compartido.
   */
  private async ejecutarTool(
    toolName: string,
    args: Record<string, unknown>,
    tokenJwt: string,
  ): Promise<ResultadoEjecucionToolMcp> {
    if (this.customToolExecutor) {
      try {
        const raw = await this.customToolExecutor(toolName, args, tokenJwt);
        if (typeof raw === 'string') {
          return {
            texto: raw,
            textoParaModelo: raw,
            isError: false,
          };
        }
        return raw;
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        const textoError = `Error al ejecutar la herramienta '${toolName}': ${msg}`;
        return {
          texto: textoError,
          textoParaModelo: textoError,
          isError: true,
        };
      }
    }

    const res = await this.mcpToolClient.ejecutarTool(toolName, args, tokenJwt);
    if (res.isFailure) {
      return {
        texto: res.error.message,
        textoParaModelo: res.error.message,
        isError: true,
      };
    }

    return res.value;
  }

  private construirResumenConfirmacion(
    toolName: string,
    args: Record<string, unknown>,
  ): string {
    if (toolName === 'crear-producto') {
      const nombre = args['nombre'] ? `"${String(args['nombre'])}"` : 'nuevo producto';
      const sku = args['sku'] ? ` (SKU: ${String(args['sku'])})` : '';
      const precio =
        args['precioVenta'] !== undefined
          ? `, precio de venta: ${String(args['precioVenta'])}`
          : '';
      return `Crear producto ${nombre}${sku}${precio}`;
    }

    if (toolName === 'ajustar-stock') {
      const refProducto =
        args['producto'] ?? args['nombre'] ?? args['sku'] ?? args['productoId'] ?? 'seleccionado';
      const cantidad = args['cantidad'] !== undefined ? `${String(args['cantidad'])} unidades` : 'cantidad indicada';
      const tipo = args['tipoAjuste'] ?? args['tipo'] ?? '';
      const sede = args['sucursal'] ?? args['sucursalId'];
      return `Ajustar stock del producto "${String(refProducto)}" (${tipo ? `${String(tipo)}: ` : ''}${cantidad}${sede ? `, sucursal: ${String(sede)}` : ''})`;
    }

    const detalles = Object.entries(args)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(', ');

    return detalles ? `Ejecutar ${toolName} (${detalles})` : `Ejecutar ${toolName}`;
  }

  /**
   * Limpia recursivamente elementos de esquema JSON que Gemini no acepta
   * ($schema, $ref, anyOf, oneOf, allOf, default, additionalProperties, etc.),
   * conservando únicamente las claves permitidas:
   * type, properties, required, enum, description, items, nullable, format.
   */
  public sanitizarSchemaParaGemini(schema: Record<string, unknown>): Record<string, unknown> {
    const CLAVES_PERMITIDAS = new Set([
      'type',
      'properties',
      'required',
      'enum',
      'description',
      'items',
      'nullable',
      'format',
    ]);

    const limpiarNodo = (nodo: unknown): Record<string, unknown> => {
      if (typeof nodo !== 'object' || nodo === null || Array.isArray(nodo)) {
        return {};
      }

      const src = nodo as Record<string, unknown>;
      const limpio: Record<string, unknown> = {};

      // Si viene con anyOf / oneOf sin type, inferir el tipo primario soportado por Gemini
      if (!src['type'] && (Array.isArray(src['anyOf']) || Array.isArray(src['oneOf']))) {
        const variantes = ((src['anyOf'] ?? src['oneOf']) as Array<Record<string, unknown>>).filter(
          (v) => typeof v === 'object' && v !== null,
        );
        const tipos = variantes.map((v) => v['type']).filter((t): t is string => typeof t === 'string');
        if (tipos.includes('string')) {
          limpio['type'] = 'string';
        } else if (tipos.includes('number')) {
          limpio['type'] = 'number';
        } else if (tipos.includes('integer')) {
          limpio['type'] = 'integer';
        } else if (tipos.includes('boolean')) {
          limpio['type'] = 'boolean';
        } else if (tipos[0]) {
          limpio['type'] = tipos[0];
        }
      }

      for (const [key, value] of Object.entries(src)) {
        if (!CLAVES_PERMITIDAS.has(key) || value === undefined) {
          continue;
        }

        if (key === 'properties' && typeof value === 'object' && value !== null && !Array.isArray(value)) {
          const propsLimpias: Record<string, unknown> = {};
          for (const [propName, propVal] of Object.entries(value as Record<string, unknown>)) {
            propsLimpias[propName] = limpiarNodo(propVal);
          }
          limpio['properties'] = propsLimpias;
        } else if (key === 'items' && typeof value === 'object' && value !== null) {
          limpio['items'] = Array.isArray(value) ? limpiarNodo(value[0]) : limpiarNodo(value);
        } else if (key === 'required' && Array.isArray(value)) {
          const req = value.filter((item): item is string => typeof item === 'string');
          if (req.length > 0) {
            limpio['required'] = req;
          }
        } else if (key === 'enum' && Array.isArray(value)) {
          limpio['enum'] = value.map((v) => String(v));
        } else {
          limpio[key] = value;
        }
      }

      if (!limpio['type']) {
        limpio['type'] = limpio['properties'] ? 'object' : 'string';
      }

      return limpio;
    };

    return limpiarNodo(schema);
  }
}
