import { DomainError } from '@inventa/shared-kernel';

export class ErrorComunicacionAsistenteError extends DomainError {
  public readonly code = 'ERROR_COMUNICACION_ASISTENTE';
  constructor(mensaje: string = 'No se pudo establecer comunicación con el modelo de inteligencia artificial.') {
    super(mensaje);
  }
}

export class MensajeAsistenteVacioError extends DomainError {
  public readonly code = 'MENSAJE_ASISTENTE_VACIO';
  constructor() {
    super('El mensaje para el asistente conversacional no puede estar vacío.');
  }
}

export class ToolNoEncontradaMcpError extends DomainError {
  public readonly code = 'TOOL_NO_ENCONTRADA';
  constructor(toolName: string) {
    super(
      toolName
        ? `La herramienta '${toolName}' no existe o no está autorizada para tu sesión.`
        : 'El nombre de la herramienta MCP es obligatorio.',
    );
  }
}

export class ToolRequiereConfirmacionError extends DomainError {
  public readonly code = 'TOOL_REQUIERE_CONFIRMACION';
  constructor(toolName: string) {
    super(`La herramienta '${toolName}' modifica datos y requiere confirmación explícita antes de ejecutarse.`);
  }
}
