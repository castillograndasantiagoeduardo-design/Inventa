import { DomainError } from '@inventa/shared-kernel';

export class SucursalNoEncontradaError extends DomainError {
  public readonly code = 'SUCURSAL_NO_ENCONTRADA';
  constructor() { super('La sucursal no existe.'); }
}

export class SucursalDuplicadaError extends DomainError {
  public readonly code = 'SUCURSAL_DUPLICADA';
  constructor(nombre: string) {
    super(`Ya existe una sucursal con el nombre "${nombre}".`);
  }
}

export class SucursalInactivaError extends DomainError {
  public readonly code = 'SUCURSAL_INACTIVA';
  constructor() { super('No se puede asignar una sucursal inactiva.'); }
}

export class UsuarioNoEncontradoError extends DomainError {
  public readonly code = 'USUARIO_NO_ENCONTRADO';
  constructor() { super('El usuario no existe.'); }
}

export class RolNoEncontradoError extends DomainError {
  public readonly code = 'ROL_NO_ENCONTRADO';
  constructor() { super('El rol indicado no existe.'); }
}

export class EmailYaRegistradoError extends DomainError {
  public readonly code = 'EMAIL_YA_REGISTRADO';
  constructor() { super('Ya existe un usuario con ese correo.'); }
}

export class DocumentoYaRegistradoError extends DomainError {
  public readonly code = 'DOCUMENTO_YA_REGISTRADO';
  constructor() { super('Ya existe un empleado con ese documento.'); }
}

export class UltimoSuperAdminError extends DomainError {
  public readonly code = 'ULTIMO_SUPER_ADMIN';
  constructor() {
    super('No puedes quitar el rol ni desactivar al único Super Admin activo.');
  }
}

export class AreaNoEncontradaError extends DomainError {
  public readonly code = 'AREA_NO_ENCONTRADA';
  constructor() { super('El área no existe.'); }
}

export class AreaDuplicadaError extends DomainError {
  public readonly code = 'AREA_DUPLICADA';
  constructor(nombre: string) {
    super(`Ya existe un área con el nombre "${nombre}" en esta sucursal.`);
  }
}

export class AreaTieneEmpleadosError extends DomainError {
  public readonly code = 'AREA_TIENE_EMPLEADOS';
  constructor(total: number) {
    super(`No se puede eliminar el área porque tiene ${total} empleado(s) asignado(s).`);
  }
}

export class EmpleadoNoEncontradoError extends DomainError {
  public readonly code = 'EMPLEADO_NO_ENCONTRADO';
  constructor() { super('El empleado no existe.'); }
}

export class AreaNoPerteneceASucursalError extends DomainError {
  public readonly code = 'AREA_NO_PERTENECE_A_SUCURSAL';
  constructor() { super('El área indicada no pertenece a la sucursal asignada al empleado.'); }
}

export class EmpleadoInactivoError extends DomainError {
  public readonly code = 'EMPLEADO_INACTIVO';
  constructor() { super('No se puede registrar o modificar el salario de un empleado inactivo.'); }
}

export class AlertaAdminNoEncontradaError extends DomainError {
  public readonly code = 'ALERTA_ADMIN_NO_ENCONTRADA';
  constructor() { super('La alerta administrativa no existe.'); }
}

export class RangoFechasInvalidoError extends DomainError {
  public readonly code = 'RANGO_FECHAS_INVALIDO';
  constructor() { super('La fecha inicial no puede ser posterior a la fecha final.'); }
}

export class RangoExcedeMaximoError extends DomainError {
  public readonly code = 'RANGO_EXCEDE_MAXIMO';
  constructor(maxDias: number = 366) {
    super(`El rango de fechas no puede superar los ${maxDias} días.`);
  }
}

export class SedePrincipalNoInactivableError extends DomainError {
  public readonly code = 'SEDE_PRINCIPAL_NO_INACTIVABLE';
  constructor() {
    super('La Sede Principal (id: 1) está reservada para el sistema y no puede ser inactivada.');
  }
}

export class SucursalTieneUsuariosActivosError extends DomainError {
  public readonly code = 'SUCURSAL_TIENE_USUARIOS_ACTIVOS';
  constructor(total: number) {
    super(`No se puede inactivar la sucursal porque tiene ${total} usuario(s) activo(s) asignado(s).`);
  }
}

export interface CandidatoSucursalAmbigua {
  id: number;
  nombre: string;
}

export class SucursalAmbiguaError extends DomainError {
  public readonly code = 'SUCURSAL_AMBIGUA';
  public readonly candidatos: CandidatoSucursalAmbigua[];

  constructor(termino: string, candidatos: CandidatoSucursalAmbigua[]) {
    const lista = candidatos.map((c) => `${c.nombre} (ID: ${c.id})`).join(', ');
    super(`El criterio "${termino}" coincide con varias sucursales: ${lista}. Por favor, especifica cuál deseas consultar.`);
    this.candidatos = candidatos;
  }
}

export class SucursalesComparacionIgualesError extends DomainError {
  public readonly code = 'SUCURSALES_COMPARACION_IGUALES';
  constructor() {
    super('Debes seleccionar dos sucursales distintas para realizar la comparación.');
  }
}



