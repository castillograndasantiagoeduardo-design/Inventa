/**
 * container.ts — Composition Root de Inventa.
 *
 * createContainer(env) es la función que conecta todos los paquetes:
 *   1. Lee la configuración validada del entorno.
 *   2. Crea el cliente de base de datos.
 *   3. Instancia los repositorios (database) pasándoles el cliente.
 *   4. Instancia los servicios técnicos (platform): jwt, hashing, mailer…
 *   5. Instancia los casos de uso (core) pasándoles los repositorios y servicios.
 *   6. Devuelve un objeto con todos los casos de uso listos para usar.
 */

import { EMISOR_FISCAL_DEFAULT, PARAMETROS_FISCALES_DEFAULT } from '@inventa/contracts';
import {
  crearDatabaseEnrutada,
  ejecutarConEmpresa,
  obtenerEmpresaIdActual,
  contextoPorDefecto,
  ResolutorEmpresas,
  TopePermisosPlan,
  conTopePlan,
  DirectorioCentral,
  conDirectorioCentral,
  AprovisionadorEmpresas,
  type ContextoEmpresa,
  type DatosNuevaEmpresa,
  type EmpresaAprovisionada,
} from '../../database/src/tenancy/index.ts';
import { DrizzleUsuarioRepository } from '../../database/src/repositories/autenticacion/drizzle-usuario.repository.ts';
import { DrizzleRolRepository } from '../../database/src/repositories/autenticacion/drizzle-rol.repository.ts';
import { DrizzleRefreshTokenRepository } from '../../database/src/repositories/autenticacion/drizzle-refresh-token.repository.ts';
import { DrizzleIntentoLoginRepository } from '../../database/src/repositories/autenticacion/drizzle-intento-login.repository.ts';
import { DrizzleSucursalRepository } from '../../database/src/repositories/administracion/drizzle-sucursal.repository.ts';
import { DrizzleAuditoriaRepository } from '../../database/src/repositories/administracion/drizzle-auditoria.repository.ts';
import { DrizzleGestionUsuarioRepository } from '../../database/src/repositories/administracion/drizzle-gestion-usuario.repository.ts';
import { DrizzleClienteRepository } from '../../database/src/repositories/facturacion/drizzle-cliente.repository.ts';
import { DrizzleCategoriaRepository } from '../../database/src/repositories/inventario/drizzle-categoria.repository.ts';
import { DrizzleProveedorRepository } from '../../database/src/repositories/inventario/drizzle-proveedor.repository.ts';
import { DrizzleProductoRepository } from '../../database/src/repositories/inventario/drizzle-producto.repository.ts';
import { DrizzleMovimientoInventarioRepository } from '../../database/src/repositories/inventario/drizzle-movimiento-inventario.repository.ts';
import { DrizzleInventarioSucursalRepository } from '../../database/src/repositories/inventario/drizzle-inventario-sucursal.repository.ts';
import { DrizzleTurnoCajaRepository } from '../../database/src/repositories/facturacion/drizzle-turno-caja.repository.ts';
import { DrizzleUsuarioSucursalRepository } from '../../database/src/repositories/administracion/drizzle-usuario-sucursal.repository.ts';
import { DrizzleSucursalesAutorizadasRepository } from '../../database/src/repositories/autenticacion/drizzle-sucursales-autorizadas.repository.ts';
import { DrizzlePerfilSesionRepository } from '../../database/src/repositories/autenticacion/drizzle-perfil-sesion.repository.ts';
import { DrizzleAlertaStockRepository } from '../../database/src/repositories/administracion/drizzle-alerta-stock.repository.ts';
import { DrizzleAreaRepository } from '../../database/src/repositories/administracion/drizzle-area.repository.ts';
import { DrizzleEmpleadoRepository } from '../../database/src/repositories/administracion/drizzle-empleado.repository.ts';
import { DrizzleHistorialSalarioRepository } from '../../database/src/repositories/administracion/drizzle-historial-salario.repository.ts';
import { DrizzleAlertaAdminRepository } from '../../database/src/repositories/administracion/drizzle-alerta-admin.repository.ts';
import { DrizzleMetricasAdminRepository } from '../../database/src/repositories/administracion/drizzle-metricas-admin.repository.ts';
import { DrizzleReportesAdminRepository } from '../../database/src/repositories/administracion/drizzle-reportes-admin.repository.ts';



import { DrizzleSucursalOperadorRepository } from '../../database/src/repositories/facturacion/drizzle-sucursal-operador.repository.ts';
import { DrizzleFacturaRepository } from '../../database/src/repositories/facturacion/drizzle-factura.repository.ts';
import { DrizzleCotizacionB2BRepository } from '../../database/src/repositories/facturacion/drizzle-cotizacion-b2b.repository.ts';
import { DrizzleCarteraRepository } from '../../database/src/repositories/facturacion/drizzle-cartera.repository.ts';
import { DrizzleSolicitudCreditoB2BRepository } from '../../database/src/repositories/facturacion/drizzle-solicitud-credito-b2b.repository.ts';
import { DrizzleFacturaElectronicaRepository } from '../../database/src/repositories/facturacion/drizzle-factura-electronica.repository.ts';
import { DrizzleDevolucionVentaRepository } from '../../database/src/repositories/facturacion/drizzle-devolucion-venta.repository.ts';
import { DrizzlePasswordResetRepository } from '../../database/src/repositories/autenticacion/drizzle-password-reset.repository.ts';
import { DrizzleLogMcpToolRepository } from '../../database/src/repositories/mcp-audit/drizzle-log-mcp-tool.repository.ts';
import { DrizzleCategoriaActivoRepository } from '../../database/src/repositories/logistica/drizzle-categoria-activo.repository.ts';
import { DrizzleActivoRepository } from '../../database/src/repositories/logistica/drizzle-activo.repository.ts';
import { DrizzleAsignacionActivoRepository } from '../../database/src/repositories/logistica/drizzle-asignacion-activo.repository.ts';
import { DrizzleMantenimientoActivoRepository } from '../../database/src/repositories/logistica/drizzle-mantenimiento-activo.repository.ts';



import { JwtTokenService } from '../../platform/src/jwt/jwt-token-service.ts';
import { JwtCuentaTokenService } from '../../platform/src/jwt/jwt-cuenta-token-service.ts';
import { PasarelaSimulada } from '../../platform/src/pagos/pasarela-simulada.ts';
import { AnalizadorLogoPng } from '../../platform/src/marca/analizador-logo.ts';
import { MockCentralRiesgoAdapter } from '../../platform/src/riesgo/mock-central-riesgo.adapter.ts';
import { MockPagareElectronicoAdapter } from '../../platform/src/riesgo/mock-pagare-electronico.adapter.ts';
import { MockDianService } from '../../platform/src/dian/mock-dian.service.ts';
import {
  CentralCuentaRepository,
  CentralMarcaEmpresaRepository,
  CentralPagoRepository,
  CentralPlanRepository,
  CentralSuscripcionRepository,
} from '../../database/src/repositories/suscripciones/central-suscripciones.repositories.ts';
import {
  RegistrarCuentaUseCase,
  IniciarSesionCuentaUseCase,
  ObtenerMiCuentaUseCase,
  ListarPlanesUseCase,
  IniciarPagoUseCase,
  ConfirmarPagoUseCase,
  ConsultarPagoUseCase,
  ActualizarLogoCuentaUseCase,
  ActualizarLogoEmpresaUseCase,
  ObtenerMarcaEmpresaUseCase,
  type ITokenCuentaService,
  type IAprovisionadorEmpresas,
  type ConfiguracionFiscalB2B,
} from '@inventa/core';
import { Argon2PasswordHasher } from '../../platform/src/hashing/argon2-password-hasher.ts';
import { TotpService } from '../../platform/src/totp/totp-service.ts';
import { PlatformMailer } from '../../platform/src/mailer/mailer.ts';
import { GmailMailer } from '../../platform/src/mailer/gmail-mailer.ts';
import {
  generarCodigoOtp,
  hashearCodigoOtp,
  compararCodigoOtp,
  generarResetToken,
  hashearResetToken,
} from '../../platform/src/crypto/reset-crypto.ts';
import { GeminiAsistenteService } from '../../platform/src/asistente/gemini-asistente.service.ts';
import { McpHttpClient } from '../../platform/src/asistente/mcp-http-client.ts';
import { validarYObtenerJwtSecret } from '../../platform/src/config/jwt.config.ts';




import {
  LoginUseCase,
  LogoutUseCase,
  PoliticaBloqueoLogin,
  ValidarPermisoUseCase,
  RenovarTokenUseCase,
  Configurar2FAUseCase,
  Activar2FAUseCase,
  Verificar2FALoginUseCase,
  Desactivar2FAUseCase,
  SolicitarRecuperacionPasswordUseCase,
  ValidarTokenPasswordResetUseCase,
  RestablecerPasswordUseCase,
  ForgotPasswordUseCase,
  VerifyCodeUseCase,
  ResetPasswordUseCase,
  ObtenerSesionActualUseCase,

  ListarSucursalesUseCase,
  CrearSucursalUseCase,
  EditarSucursalUseCase,
  ObtenerDetalleSucursalUseCase,
  ListarAreasPorSucursalUseCase,
  CrearAreaUseCase,
  EditarAreaUseCase,
  EliminarAreaUseCase,
  ListarEmpleadosUseCase,
  ObtenerEmpleadoPorIdUseCase,
  EditarEmpleadoUseCase,
  ListarUsuariosUseCase,
  ListarRolesUseCase,
  CrearUsuarioUseCase,
  CambiarRolUsuarioUseCase,
  CambiarEstadoUsuarioUseCase,
  RegistrarClienteUseCase,
  ActualizarClienteUseCase,
  ObtenerClientePorIdUseCase,
  BuscarClientesUseCase,
  EvaluadorCreditoB2B,
  SimularCreditoClienteB2BUseCase,
  DecidirCreditoClienteB2BUseCase,
  ListarCreditosPendientesUseCase,
  CrearCotizacionB2BUseCase,
  ListarCotizacionesB2BUseCase,
  ObtenerCotizacionB2BUseCase,
  AvalarCotizacionB2BUseCase,
  FacturarCotizacionB2BUseCase,
  ActualizarEstadoPedidoB2BUseCase,
  ListarEmpresasB2BUseCase,
  ObtenerEmpresaB2BDetalleUseCase,
  ListarCarteraUseCase,
  ListarEmpresasEnMoraUseCase,
  RegistrarAbonoCreditoUseCase,
  AvisarPagoCreditoUseCase,
  ResolverAvisoPagoUseCase,
  ListarAvisosPagoUseCase,
  ListarCategoriasUseCase,
  ObtenerCategoriaPorIdUseCase,
  CrearCategoriaUseCase,
  EditarCategoriaUseCase,
  InactivarCategoriaUseCase,
  ReactivarCategoriaUseCase,
  CambiarEstadoCategoriaUseCase,
  ListarProveedoresUseCase,
  ObtenerProveedorPorIdUseCase,
  CrearProveedorUseCase,
  EditarProveedorUseCase,
  InactivarProveedorUseCase,
  ReactivarProveedorUseCase,
  CambiarEstadoProveedorUseCase,
  ConsultarAuditoriaUseCase,
  ExportarAuditoriaCsvUseCase,
  ListarProductosUseCase,
  ObtenerProductoPorIdUseCase,
  CrearProductoUseCase,
  EditarProductoUseCase,
  InactivarProductoUseCase,
  ReactivarProductoUseCase,
  CambiarEstadoProductoUseCase,
  RestablecerPasswordUsuarioUseCase,
  AbrirTurnoCajaUseCase,
  CerrarTurnoCajaUseCase,
  CerrarTurnoAdministrativoUseCase,
  ConsultarHistorialTurnosUseCase,
  ObtenerCorteTurnoUseCase,
  ObtenerTurnoActualUseCase,
  ListarTurnosAbiertosUseCase,
  AsignarSucursalesUsuarioUseCase,
  ObtenerSucursalesUsuarioUseCase,
  ResolverAlcanceSucursalUseCase,
  ConsultarAlertasStockUseCase,
  RegistrarAumentoSalarioUseCase,
  ConsultarHistorialSalariosUseCase,
  CrearAlertaAdminUseCase,
  ListarAlertasAdminUseCase,
  AtenderAlertaAdminUseCase,
  ConsultarMetricasGananciasUseCase,
  ConsultarTendenciasVentasUseCase,
  ConsultarRendimientoSucursalesUseCase,
  ConsultarRankingProductosUseCase,
  ConsultarComparativoInventarioUseCase,
  ConsultarResumenDashboardUseCase,
  ConsultarRankingVendedoresUseCase,
  ConsultarVentasPorMetodoPagoUseCase,
  ConsultarDevolucionesAnulacionesUseCase,
  CompararSucursalesUseCase,
  CrearFacturaUseCase,
  ListarFacturasUseCase,
  ObtenerFacturaPorIdUseCase,
  EmitirAlertaFacturacionUseCase,
  AnularFacturaUseCase,
  RegistrarEntradaInventarioUseCase,
  RegistrarSalidaInventarioUseCase,
  ConsultarKardexUseCase,
  ConfigurarStockMinimoUseCase,
  ConsultarStockSucursalUseCase,
  ListarStockSucursalUseCase,
  ConsultarHistorialPreciosUseCase,
  ListarEntradasInventarioUseCase,
  ObtenerEntradaInventarioPorIdUseCase,
  AnularEntradaInventarioUseCase,
  AjustarInventarioUseCase,
  TransferirMercanciaUseCase,
  ListarSucursalesDestinoTransferenciaUseCase,
  ListarMovimientosTransferenciaUseCase,
  ImportarProductosUseCase,
  ExportarProductosCsvUseCase,
  ExportarKardexCsvUseCase,
  RegistrarLogMcpToolUseCase,
  ConsultarLogsMcpToolsUseCase,
  ConversarConAsistenteUseCase,
  ConfirmarOperacionMcpUseCase,
  EjecutarConsultaRapidaMcpUseCase,
  CrearCategoriaActivoUseCase,
  ListarCategoriasActivosUseCase,
  EditarCategoriaActivoUseCase,
  CambiarEstadoCategoriaActivoUseCase,
  CrearActivoUseCase,
  EditarActivoUseCase,
  ListarActivosUseCase,
  DarBajaActivoUseCase,
  AsignarActivoEmpleadoUseCase,
  AsignarActivoAreaUseCase,
  DevolverActivoUseCase,
  ConsultarHistorialAsignacionesUseCase,
  RegistrarMantenimientoUseCase,
  FinalizarMantenimientoUseCase,
  ListarMantenimientosUseCase,
  ConsultarHistorialMantenimientosUseCase,
  ConsultarActivoUseCase,
  RegistrarDevolucionUseCase,
  GenerarReporteVentasUseCase,
  GenerarReporteProductosUseCase,
  GenerarReporteInventarioUseCase,
  ExportarReporteCsvUseCase,
  EvaluarUnderwritingCreditoB2BUseCase,
  FirmarPagareElectronicoUseCase,
  EmitirFacturaElectronicaDianUseCase,
  ObtenerFacturaElectronicaDianUseCase,
  RegistrarEventoRadianUseCase,
  EnviarAvisoPrevioLey2157UseCase,
  SimularPasoTiempoCreditoUseCase,
} from '@inventa/core';

export interface AppContainer {
  autenticacion: {
    login: LoginUseCase;
    logout: LogoutUseCase;
    validarPermiso: ValidarPermisoUseCase;
    renovarToken: RenovarTokenUseCase;
    resolverAlcanceSucursal: ResolverAlcanceSucursalUseCase;
    configurar2FA: Configurar2FAUseCase;
    activar2FA: Activar2FAUseCase;
    verificar2FALogin: Verificar2FALoginUseCase;
    desactivar2FA: Desactivar2FAUseCase;
    solicitarRecuperacionPassword: SolicitarRecuperacionPasswordUseCase;
    validarTokenPasswordReset: ValidarTokenPasswordResetUseCase;
    restablecerPassword: RestablecerPasswordUseCase;
    forgotPassword: ForgotPasswordUseCase;
    verifyCode: VerifyCodeUseCase;
    resetPassword: ResetPasswordUseCase;
    obtenerSesionActual: ObtenerSesionActualUseCase;
  };

  administracion: {
    listarSucursales: ListarSucursalesUseCase;
    obtenerDetalleSucursal: ObtenerDetalleSucursalUseCase;
    crearSucursal: CrearSucursalUseCase;
    editarSucursal: EditarSucursalUseCase;
    listarAreasPorSucursal: ListarAreasPorSucursalUseCase;
    crearArea: CrearAreaUseCase;
    editarArea: EditarAreaUseCase;
    eliminarArea: EliminarAreaUseCase;
    listarEmpleados: ListarEmpleadosUseCase;
    obtenerEmpleadoPorId: ObtenerEmpleadoPorIdUseCase;
    editarEmpleado: EditarEmpleadoUseCase;
    listarUsuarios: ListarUsuariosUseCase;
    listarRoles: ListarRolesUseCase;
    crearUsuario: CrearUsuarioUseCase;
    cambiarRolUsuario: CambiarRolUsuarioUseCase;
    cambiarEstadoUsuario: CambiarEstadoUsuarioUseCase;
    consultarAuditoria: ConsultarAuditoriaUseCase;
    exportarAuditoriaCsv: ExportarAuditoriaCsvUseCase;
    restablecerPasswordUsuario: RestablecerPasswordUsuarioUseCase;
    asignarSucursalesUsuario: AsignarSucursalesUsuarioUseCase;
    obtenerSucursalesUsuario: ObtenerSucursalesUsuarioUseCase;
    consultarAlertasStock: ConsultarAlertasStockUseCase;
    registrarAumentoSalario: RegistrarAumentoSalarioUseCase;
    consultarHistorialSalarios: ConsultarHistorialSalariosUseCase;
    crearAlertaAdmin: CrearAlertaAdminUseCase;
    listarAlertasAdmin: ListarAlertasAdminUseCase;
    atenderAlertaAdmin: AtenderAlertaAdminUseCase;
    consultarMetricasGanancias: ConsultarMetricasGananciasUseCase;
    consultarTendenciasVentas: ConsultarTendenciasVentasUseCase;
    consultarRendimientoSucursales: ConsultarRendimientoSucursalesUseCase;
    consultarRankingProductos: ConsultarRankingProductosUseCase;
    consultarComparativoInventario: ConsultarComparativoInventarioUseCase;
    consultarResumenDashboard: ConsultarResumenDashboardUseCase;
    consultarRankingVendedores: ConsultarRankingVendedoresUseCase;
    consultarVentasPorMetodoPago: ConsultarVentasPorMetodoPagoUseCase;
    consultarDevolucionesAnulaciones: ConsultarDevolucionesAnulacionesUseCase;
    compararSucursales: CompararSucursalesUseCase;
    generarReporteVentas: GenerarReporteVentasUseCase;
    generarReporteProductos: GenerarReporteProductosUseCase;
    generarReporteInventario: GenerarReporteInventarioUseCase;
    exportarReporteCsv: ExportarReporteCsvUseCase;
  };
  inventario: {
    listarCategorias: ListarCategoriasUseCase;
    obtenerCategoriaPorId: ObtenerCategoriaPorIdUseCase;
    crearCategoria: CrearCategoriaUseCase;
    editarCategoria: EditarCategoriaUseCase;
    inactivarCategoria: InactivarCategoriaUseCase;
    reactivarCategoria: ReactivarCategoriaUseCase;
    cambiarEstadoCategoria: CambiarEstadoCategoriaUseCase;
    listarProveedores: ListarProveedoresUseCase;
    obtenerProveedorPorId: ObtenerProveedorPorIdUseCase;
    crearProveedor: CrearProveedorUseCase;
    editarProveedor: EditarProveedorUseCase;
    inactivarProveedor: InactivarProveedorUseCase;
    reactivarProveedor: ReactivarProveedorUseCase;
    cambiarEstadoProveedor: CambiarEstadoProveedorUseCase;
    listarProductos: ListarProductosUseCase;
    obtenerProductoPorId: ObtenerProductoPorIdUseCase;
    crearProducto: CrearProductoUseCase;
    editarProducto: EditarProductoUseCase;
    inactivarProducto: InactivarProductoUseCase;
    reactivarProducto: ReactivarProductoUseCase;
    cambiarEstadoProducto: CambiarEstadoProductoUseCase;
    registrarEntrada: RegistrarEntradaInventarioUseCase;
    registrarSalida: RegistrarSalidaInventarioUseCase;
    consultarKardex: ConsultarKardexUseCase;
    configurarStockMinimo: ConfigurarStockMinimoUseCase;
    consultarStockSucursal: ConsultarStockSucursalUseCase;
    listarStockSucursal: ListarStockSucursalUseCase;
    consultarHistorialPrecios: ConsultarHistorialPreciosUseCase;
    listarEntradas: ListarEntradasInventarioUseCase;
    obtenerEntradaPorId: ObtenerEntradaInventarioPorIdUseCase;
    anularEntrada: AnularEntradaInventarioUseCase;
    ajustarInventario: AjustarInventarioUseCase;
    transferirMercancia: TransferirMercanciaUseCase;
    listarSucursalesDestinoTransferencia: ListarSucursalesDestinoTransferenciaUseCase;
    listarMovimientosTransferencia: ListarMovimientosTransferenciaUseCase;
    importarProductos: ImportarProductosUseCase;
    exportarProductosCsv: ExportarProductosCsvUseCase;
    exportarKardexCsv: ExportarKardexCsvUseCase;
  };
  facturacion: {
    registrarCliente: RegistrarClienteUseCase;
    actualizarCliente: ActualizarClienteUseCase;
    obtenerClientePorId: ObtenerClientePorIdUseCase;
    buscarClientes: BuscarClientesUseCase;
    simularCreditoB2B: SimularCreditoClienteB2BUseCase;
    decidirCreditoClienteB2B: DecidirCreditoClienteB2BUseCase;
    listarCreditosPendientes: ListarCreditosPendientesUseCase;
    abrirTurnoCaja: AbrirTurnoCajaUseCase;
    cerrarTurnoCaja: CerrarTurnoCajaUseCase;
    cerrarTurnoAdministrativo: CerrarTurnoAdministrativoUseCase;
    consultarHistorialTurnos: ConsultarHistorialTurnosUseCase;
    obtenerCorteTurno: ObtenerCorteTurnoUseCase;
    obtenerTurnoActual: ObtenerTurnoActualUseCase;
    listarTurnosAbiertos: ListarTurnosAbiertosUseCase;
    crearFactura: CrearFacturaUseCase;
    listarFacturas: ListarFacturasUseCase;
    obtenerFacturaPorId: ObtenerFacturaPorIdUseCase;
    emitirAlertaFacturacion: EmitirAlertaFacturacionUseCase;
    anularFactura: AnularFacturaUseCase;
    registrarDevolucion: RegistrarDevolucionUseCase;
    crearCotizacionB2B: CrearCotizacionB2BUseCase;
    listarCotizacionesB2B: ListarCotizacionesB2BUseCase;
    obtenerCotizacionB2B: ObtenerCotizacionB2BUseCase;
    avalarCotizacionB2B: AvalarCotizacionB2BUseCase;
    facturarCotizacionB2B: FacturarCotizacionB2BUseCase;
    actualizarEstadoPedidoB2B: ActualizarEstadoPedidoB2BUseCase;
    listarEmpresasB2B: ListarEmpresasB2BUseCase;
    obtenerEmpresaB2BDetalle: ObtenerEmpresaB2BDetalleUseCase;
    listarCartera: ListarCarteraUseCase;
    listarEmpresasEnMora: ListarEmpresasEnMoraUseCase;
    registrarAbonoCredito: RegistrarAbonoCreditoUseCase;
    avisarPagoCredito: AvisarPagoCreditoUseCase;
    resolverAvisoPago: ResolverAvisoPagoUseCase;
    listarAvisosPago: ListarAvisosPagoUseCase;
    evaluarUnderwritingCreditoB2B: EvaluarUnderwritingCreditoB2BUseCase;
    firmarPagareElectronico: FirmarPagareElectronicoUseCase;
    emitirFacturaElectronicaDian: EmitirFacturaElectronicaDianUseCase;
    obtenerFacturaElectronicaDian: ObtenerFacturaElectronicaDianUseCase;
    registrarEventoRadian: RegistrarEventoRadianUseCase;
    enviarAvisoPrevioLey2157: EnviarAvisoPrevioLey2157UseCase;
    simularPasoTiempoCredito: SimularPasoTiempoCreditoUseCase;
    /** Perfil fiscal del emisor + parámetros vigentes (UVT, IBC) y si el simulador de demo está activo. */
    configuracionFiscal: ConfiguracionFiscalB2B & { simuladorTiempoActivo: boolean };
  };
  logistica: {
    crearCategoriaActivo: CrearCategoriaActivoUseCase;
    listarCategoriasActivos: ListarCategoriasActivosUseCase;
    editarCategoriaActivo: EditarCategoriaActivoUseCase;
    cambiarEstadoCategoriaActivo: CambiarEstadoCategoriaActivoUseCase;
    crearActivo: CrearActivoUseCase;
    editarActivo: EditarActivoUseCase;
    listarActivos: ListarActivosUseCase;
    darBajaActivo: DarBajaActivoUseCase;
    asignarActivoEmpleado: AsignarActivoEmpleadoUseCase;
    asignarActivoArea: AsignarActivoAreaUseCase;
    devolverActivo: DevolverActivoUseCase;
    consultarHistorialAsignaciones: ConsultarHistorialAsignacionesUseCase;
    registrarMantenimiento: RegistrarMantenimientoUseCase;
    finalizarMantenimiento: FinalizarMantenimientoUseCase;
    listarMantenimientos: ListarMantenimientosUseCase;
    consultarHistorialMantenimientos: ConsultarHistorialMantenimientosUseCase;
    consultarActivo: ConsultarActivoUseCase;
  };
  mcp: {
    registrarLog: RegistrarLogMcpToolUseCase;
    consultarLogs: ConsultarLogsMcpToolsUseCase;
  };
  asistente: {
    conversar: ConversarConAsistenteUseCase;
    confirmarOperacion: ConfirmarOperacionMcpUseCase;
    ejecutarConsultaRapida: EjecutarConsultaRapidaMcpUseCase;
  };
  /** Multiempresa: resolución de la empresa de cada petición (una base de datos por empresa). */
  multiempresa: ServicioMultiempresa;
  /** Cuentas de la web, planes y pagos (base central). */
  suscripciones: {
    registrarCuenta: RegistrarCuentaUseCase;
    iniciarSesionCuenta: IniciarSesionCuentaUseCase;
    obtenerMiCuenta: ObtenerMiCuentaUseCase;
    listarPlanes: ListarPlanesUseCase;
    tokenCuenta: ITokenCuentaService;
    iniciarPago: IniciarPagoUseCase;
    confirmarPago: ConfirmarPagoUseCase;
    consultarPago: ConsultarPagoUseCase;
    actualizarLogo: ActualizarLogoCuentaUseCase;
    actualizarLogoEmpresa: ActualizarLogoEmpresaUseCase;
    obtenerMarcaEmpresa: ObtenerMarcaEmpresaUseCase;
    /** Bytes del logo PNG (null si no hay). */
    logoDeCuenta(cuentaId: string): Promise<Uint8Array | null>;
    logoDeEmpresa(empresaId: number): Promise<Uint8Array | null>;
    /** Pasarela de demostración (página de pago propia y tarjetas de prueba). */
    pasarelaSimulada: PasarelaSimulada;
    /** Abre la sesión del panel del dueño en su empresa (tras pagar, sin pedir de nuevo la clave). */
    emitirSesionDueno(empresaId: number, email: string): Promise<{ accessToken: string; refreshToken: string } | null>;
  };
}

export interface ServicioMultiempresa {
  /** Ejecuta fn con la empresa indicada como contexto (todas las consultas van a su base). */
  ejecutarConEmpresa<T>(contexto: ContextoEmpresa, fn: () => T): T;
  /** Empresa por defecto (instalación de una sola empresa / empresa n.º 1). */
  contextoPorDefecto(): ContextoEmpresa;
  /** Empresa firmada en un access token válido; null si el token es inválido o no trae empresa. */
  empresaDesdeToken(accessToken: string): Promise<ContextoEmpresa | null>;
  /** Empresa a la que pertenece un correo (directorio central). */
  empresaDesdeEmail(email: string): Promise<ContextoEmpresa | null>;
  /** Empresa por id. */
  empresaPorId(empresaId: number): Promise<ContextoEmpresa | null>;
  /** Crea la base de datos de una empresa nueva con su sede principal y su dueño. */
  aprovisionarEmpresa(datos: DatosNuevaEmpresa): Promise<EmpresaAprovisionada>;
  /** Plan vigente de una empresa (null si no tiene suscripción vigente). */
  planVigente(empresaId: number): Promise<{ planId: string; venceEn: Date } | null>;
  /** Olvida cachés de empresa y de tope de permisos (tras activar o renovar un plan). */
  invalidarCaches(empresaId?: number): void;
  /** Id de la empresa de la petición en curso (o la empresa por defecto). */
  empresaActual(): number;
}

function leerEnteroPositivo(
  valor: string | undefined,
  porDefecto: number,
  nombreVariable: string,
): number {
  if (valor === undefined || valor.trim() === '') {
    return porDefecto;
  }
  const parsed = Number(valor);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `Configuración inválida: la variable de entorno ${nombreVariable} debe ser un entero positivo mayor a 0 (recibido: "${valor}").`,
    );
  }
  return parsed;
}

export function createContainer(_env?: Record<string, string>): AppContainer {
  const getEnv = (key: string): string | undefined => _env?.[key] ?? Deno.env.get(key);

  // ─── Configuración fiscal B2B (perfil del EMISOR + parámetros con vigencia) ───
  // Nada de esto se fija en el dominio: cambia por empresa (perfil RUT, tarifa ICA del municipio)
  // y por periodo (UVT anual, IBC mensual certificado por la Superfinanciera).
  const leerNumero = (clave: string, defecto: number): number => {
    const crudo = getEnv(clave);
    const n = crudo !== undefined && crudo.trim() !== '' ? Number(crudo) : NaN;
    return Number.isFinite(n) && n >= 0 ? n : defecto;
  };
  const leerBool = (clave: string, defecto: boolean): boolean => {
    const crudo = getEnv(clave)?.trim().toLowerCase();
    if (crudo === 'true' || crudo === '1') return true;
    if (crudo === 'false' || crudo === '0') return false;
    return defecto;
  };
  const configuracionFiscalB2B: ConfiguracionFiscalB2B = {
    emisor: {
      nit: getEnv('DIAN_NIT_EMISOR') ?? EMISOR_FISCAL_DEFAULT.nit,
      razonSocial: getEnv('DIAN_RAZON_SOCIAL_EMISOR') ?? EMISOR_FISCAL_DEFAULT.razonSocial,
      granContribuyente: leerBool('EMISOR_GRAN_CONTRIBUYENTE', EMISOR_FISCAL_DEFAULT.granContribuyente),
      responsableIva: leerBool('EMISOR_RESPONSABLE_IVA', EMISOR_FISCAL_DEFAULT.responsableIva),
      autorretenedor: leerBool('EMISOR_AUTORRETENEDOR', EMISOR_FISCAL_DEFAULT.autorretenedor),
      regimenTributario: getEnv('EMISOR_REGIMEN_TRIBUTARIO') === 'simple' ? 'simple' : 'ordinario',
      tarifaIcaPorMil: leerNumero('EMISOR_TARIFA_ICA_POR_MIL', EMISOR_FISCAL_DEFAULT.tarifaIcaPorMil),
      municipioIca: getEnv('EMISOR_MUNICIPIO_ICA') ?? EMISOR_FISCAL_DEFAULT.municipioIca,
    },
    parametros: {
      uvtCop: leerNumero('B2B_UVT_COP', PARAMETROS_FISCALES_DEFAULT.uvtCop),
      uvtVigenciaAnio: leerNumero('B2B_UVT_ANIO', PARAMETROS_FISCALES_DEFAULT.uvtVigenciaAnio),
      ibcEaPct: leerNumero('B2B_IBC_EA_PCT', PARAMETROS_FISCALES_DEFAULT.ibcEaPct),
      ibcVigencia: getEnv('B2B_IBC_VIGENCIA') ?? PARAMETROS_FISCALES_DEFAULT.ibcVigencia,
    },
  };
  // El simulador de tiempo es SOLO para demos: apagado salvo que se active explícitamente.
  const sandboxDemoActivo = leerBool('B2B_SANDBOX_SIMULADOR_ACTIVO', false);

  const politicaBloqueo: PoliticaBloqueoLogin = {
    maxIntentosCuenta: leerEnteroPositivo(getEnv('LOGIN_MAX_INTENTOS_CUENTA'), 5, 'LOGIN_MAX_INTENTOS_CUENTA'),
    ventanaCuentaMinutos: leerEnteroPositivo(getEnv('LOGIN_VENTANA_CUENTA_MIN'), 5, 'LOGIN_VENTANA_CUENTA_MIN'),
    maxIntentosIp: leerEnteroPositivo(getEnv('LOGIN_MAX_INTENTOS_IP'), 20, 'LOGIN_MAX_INTENTOS_IP'),
    ventanaIpMinutos: leerEnteroPositivo(getEnv('LOGIN_VENTANA_IP_MIN'), 15, 'LOGIN_VENTANA_IP_MIN'),
  };

  const jwtSecret = validarYObtenerJwtSecret(getEnv('JWT_SECRET'));

  // Multiempresa: el db se enruta en cada consulta a la base de la empresa de la petición.
  const db = crearDatabaseEnrutada();
  const resolutorEmpresas = new ResolutorEmpresas();
  const topePermisosPlan = new TopePermisosPlan();
  const directorioCentral = new DirectorioCentral();
  const aprovisionadorEmpresas = new AprovisionadorEmpresas(undefined, directorioCentral);

  // 1. Instanciar Repositorios
  const usuarioRepository = new DrizzleUsuarioRepository(db);
  // Permisos efectivos = rol ∩ plan vigente de la empresa (sin tope en la empresa por defecto).
  const rolRepository = conTopePlan(new DrizzleRolRepository(db), topePermisosPlan);
  const refreshTokenRepository = new DrizzleRefreshTokenRepository(db);
  const intentoLoginRepository = new DrizzleIntentoLoginRepository(db);
  const sucursalRepository = new DrizzleSucursalRepository(db);
  const areaRepository = new DrizzleAreaRepository(db);
  const empleadoRepository = new DrizzleEmpleadoRepository(db);
  const historialSalarioRepository = new DrizzleHistorialSalarioRepository(db);
  // Correos únicos entre empresas + registro en el directorio central.
  const gestionUsuarioRepository = conDirectorioCentral(new DrizzleGestionUsuarioRepository(db), directorioCentral);
  const clienteRepository = new DrizzleClienteRepository(db);
  const categoriaRepository = new DrizzleCategoriaRepository(db);
  const proveedorRepository = new DrizzleProveedorRepository(db);
  const productoRepository = new DrizzleProductoRepository(db);
  const movimientoInventarioRepository = new DrizzleMovimientoInventarioRepository(db);
  const inventarioSucursalRepository = new DrizzleInventarioSucursalRepository(db);
  const usuarioSucursalRepository = new DrizzleUsuarioSucursalRepository(db);
  const auditoriaRepository = new DrizzleAuditoriaRepository(db);
  const sucursalesAutorizadasRepository = new DrizzleSucursalesAutorizadasRepository(db);
  const perfilSesionRepository = new DrizzlePerfilSesionRepository(db);
  const alertaStockRepository = new DrizzleAlertaStockRepository(db);
  const alertaAdminRepository = new DrizzleAlertaAdminRepository(db);
  const metricasAdminRepository = new DrizzleMetricasAdminRepository(db);
  const reportesAdminRepository = new DrizzleReportesAdminRepository(db);
  const turnoCajaRepository = new DrizzleTurnoCajaRepository(db);
  const sucursalOperadorRepository = new DrizzleSucursalOperadorRepository(db);
  const facturaRepository = new DrizzleFacturaRepository(db);
  const cotizacionB2BRepository = new DrizzleCotizacionB2BRepository(db);
  const carteraRepository = new DrizzleCarteraRepository(db, configuracionFiscalB2B.parametros.ibcEaPct);
  const solicitudCreditoB2BRepository = new DrizzleSolicitudCreditoB2BRepository(db);
  const facturaElectronicaRepository = new DrizzleFacturaElectronicaRepository(db);
  const devolucionVentaRepository = new DrizzleDevolucionVentaRepository(db);
  const passwordResetRepository = new DrizzlePasswordResetRepository(db);
  const categoriaActivoRepository = new DrizzleCategoriaActivoRepository(db);
  const activoRepository = new DrizzleActivoRepository(db);
  const asignacionActivoRepository = new DrizzleAsignacionActivoRepository(db);
  const mantenimientoActivoRepository = new DrizzleMantenimientoActivoRepository(db);
  // 2. Instanciar Servicios Técnicos
  const tokenService = new JwtTokenService(refreshTokenRepository, jwtSecret, obtenerEmpresaIdActual);
  const passwordHasher = new Argon2PasswordHasher();

  // Suscripciones (base central)
  const tokenCuentaService = new JwtCuentaTokenService(jwtSecret);
  const cuentaRepository = new CentralCuentaRepository();
  const planRepository = new CentralPlanRepository();
  const suscripcionRepository = new CentralSuscripcionRepository();
  const pagoRepository = new CentralPagoRepository();
  const marcaEmpresaRepository = new CentralMarcaEmpresaRepository();
  const analizadorLogo = new AnalizadorLogoPng();
  const pasarelaSimulada = new PasarelaSimulada(pagoRepository, getEnv('FRONTEND_URL') ?? 'http://localhost:3000');
  const totpService = new TotpService();
  const mailer = new PlatformMailer(getEnv('FRONTEND_URL') ?? 'http://localhost:3000');

  // 3. Instanciar Casos de Uso
  const loginUseCase = new LoginUseCase(
    usuarioRepository,
    passwordHasher,
    tokenService,
    intentoLoginRepository,
    intentoLoginRepository,
    rolRepository,
    politicaBloqueo,
    perfilSesionRepository,
  );
  const logoutUseCase = new LogoutUseCase(tokenService);
  const configurar2FAUseCase = new Configurar2FAUseCase(usuarioRepository, totpService);
  const activar2FAUseCase = new Activar2FAUseCase(usuarioRepository, totpService, auditoriaRepository);
  const verificar2FALoginUseCase = new Verificar2FALoginUseCase(
    usuarioRepository,
    totpService,
    tokenService,
    intentoLoginRepository,
    rolRepository,
    perfilSesionRepository,
  );
  const obtenerSesionActualUseCase = new ObtenerSesionActualUseCase(
    usuarioRepository,
    rolRepository,
    perfilSesionRepository,
  );
  const desactivar2FAUseCase = new Desactivar2FAUseCase(
    usuarioRepository,
    passwordHasher,
    auditoriaRepository,
  );
  const solicitarRecuperacionPasswordUseCase = new SolicitarRecuperacionPasswordUseCase(
    usuarioRepository,
    passwordResetRepository,
    mailer,
    auditoriaRepository,
  );
  const validarTokenPasswordResetUseCase = new ValidarTokenPasswordResetUseCase(
    passwordResetRepository,
  );
  const restablecerPasswordUseCase = new RestablecerPasswordUseCase(
    passwordResetRepository,
    usuarioRepository,
    passwordHasher,
    auditoriaRepository,
  );

  const resetHmacSecret = Deno.env.get('RESET_HMAC_SECRET') || 'warengine_reset_hmac_secret_production_ready_default';
  const gmailMailer = new GmailMailer();

  const forgotPasswordUseCase = new ForgotPasswordUseCase(
    usuarioRepository,
    passwordResetRepository,
    gmailMailer,
    auditoriaRepository,
    generarCodigoOtp,
    (codigo, email) => hashearCodigoOtp(codigo, email, resetHmacSecret),
  );

  const verifyCodeUseCase = new VerifyCodeUseCase(
    passwordResetRepository,
    (codigo, email, hashGuardado) => compararCodigoOtp(codigo, email, resetHmacSecret, hashGuardado),
    generarResetToken,
    hashearResetToken,
  );

  const resetPasswordUseCase = new ResetPasswordUseCase(
    passwordResetRepository,
    refreshTokenRepository,
    usuarioRepository,
    passwordHasher,
    auditoriaRepository,
    hashearResetToken,
  );

  const validarPermisoUseCase = new ValidarPermisoUseCase(
    tokenService,
    usuarioRepository,
    rolRepository,
    auditoriaRepository,
  );
  const renovarTokenUseCase = new RenovarTokenUseCase(tokenService, usuarioRepository);

  const resolverAlcanceSucursalUseCase = new ResolverAlcanceSucursalUseCase(
    usuarioRepository,
    rolRepository,
    sucursalesAutorizadasRepository,
  );

  const listarSucursalesUseCase = new ListarSucursalesUseCase(sucursalRepository);
  const obtenerDetalleSucursalUseCase = new ObtenerDetalleSucursalUseCase(sucursalRepository);
  const crearSucursalUseCase = new CrearSucursalUseCase(sucursalRepository, auditoriaRepository);
  const editarSucursalUseCase = new EditarSucursalUseCase(sucursalRepository, auditoriaRepository);

  const listarAreasPorSucursalUseCase = new ListarAreasPorSucursalUseCase(
    areaRepository,
    sucursalRepository,
  );
  const crearAreaUseCase = new CrearAreaUseCase(
    areaRepository,
    sucursalRepository,
    auditoriaRepository,
  );
  const editarAreaUseCase = new EditarAreaUseCase(areaRepository, auditoriaRepository);
  const eliminarAreaUseCase = new EliminarAreaUseCase(areaRepository, auditoriaRepository);

  const listarEmpleadosUseCase = new ListarEmpleadosUseCase(empleadoRepository, resolverAlcanceSucursalUseCase);
  const obtenerEmpleadoPorIdUseCase = new ObtenerEmpleadoPorIdUseCase(empleadoRepository, resolverAlcanceSucursalUseCase);
  const editarEmpleadoUseCase = new EditarEmpleadoUseCase(
    empleadoRepository,
    areaRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const registrarAumentoSalarioUseCase = new RegistrarAumentoSalarioUseCase(
    empleadoRepository,
    historialSalarioRepository,
    auditoriaRepository,
  );
  const consultarHistorialSalariosUseCase = new ConsultarHistorialSalariosUseCase(
    empleadoRepository,
    historialSalarioRepository,
  );
  const crearAlertaAdminUseCase = new CrearAlertaAdminUseCase(
    sucursalRepository,
    alertaAdminRepository,
    auditoriaRepository,
  );
  const listarAlertasAdminUseCase = new ListarAlertasAdminUseCase(
    resolverAlcanceSucursalUseCase,
    alertaAdminRepository,
  );
  const atenderAlertaAdminUseCase = new AtenderAlertaAdminUseCase(
    resolverAlcanceSucursalUseCase,
    alertaAdminRepository,
    auditoriaRepository,
  );

  const listarUsuariosUseCase = new ListarUsuariosUseCase(gestionUsuarioRepository);
  const listarRolesUseCase = new ListarRolesUseCase(rolRepository);
  const crearUsuarioUseCase = new CrearUsuarioUseCase(
    gestionUsuarioRepository,
    sucursalRepository,
    passwordHasher,
    auditoriaRepository,
  );
  const cambiarRolUsuarioUseCase = new CambiarRolUsuarioUseCase(
    gestionUsuarioRepository,
    auditoriaRepository,
  );
  const cambiarEstadoUsuarioUseCase = new CambiarEstadoUsuarioUseCase(
    gestionUsuarioRepository,
    auditoriaRepository,
  );
  const restablecerPasswordUsuarioUseCase = new RestablecerPasswordUsuarioUseCase(
    gestionUsuarioRepository,
    passwordHasher,
    auditoriaRepository,
  );
  const abrirTurnoCajaUseCase = new AbrirTurnoCajaUseCase(
    turnoCajaRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
  );
  const asignarSucursalesUsuarioUseCase = new AsignarSucursalesUsuarioUseCase(
    gestionUsuarioRepository,
    sucursalRepository,
    usuarioSucursalRepository,
    auditoriaRepository,
  );
  const obtenerSucursalesUsuarioUseCase = new ObtenerSucursalesUsuarioUseCase(
    gestionUsuarioRepository,
    sucursalRepository,
    usuarioSucursalRepository,  
  );
  const consultarAlertasStockUseCase = new ConsultarAlertasStockUseCase(
    resolverAlcanceSucursalUseCase,
    alertaStockRepository,
  );
  const obtenerTurnoActualUseCase = new ObtenerTurnoActualUseCase(turnoCajaRepository);
  const listarTurnosAbiertosUseCase = new ListarTurnosAbiertosUseCase(
    resolverAlcanceSucursalUseCase,
    turnoCajaRepository,
  );
  const cerrarTurnoCajaUseCase = new CerrarTurnoCajaUseCase(turnoCajaRepository, auditoriaRepository);
  const cerrarTurnoAdministrativoUseCase = new CerrarTurnoAdministrativoUseCase(
    turnoCajaRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const consultarHistorialTurnosUseCase = new ConsultarHistorialTurnosUseCase(
    turnoCajaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const obtenerCorteTurnoUseCase = new ObtenerCorteTurnoUseCase(
    turnoCajaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const crearFacturaUseCase = new CrearFacturaUseCase(
    facturaRepository,
    turnoCajaRepository,
    clienteRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
    carteraRepository,
    productoRepository,
    configuracionFiscalB2B,
  );
  const listarFacturasUseCase = new ListarFacturasUseCase(
    facturaRepository,
    sucursalOperadorRepository,
  );
  const obtenerFacturaPorIdUseCase = new ObtenerFacturaPorIdUseCase(
    facturaRepository,
    sucursalOperadorRepository,
  );
  const emitirAlertaFacturacionUseCase = new EmitirAlertaFacturacionUseCase(
    alertaAdminRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
  );
  const anularFacturaUseCase = new AnularFacturaUseCase(
    facturaRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
  );
  const registrarDevolucionUseCase = new RegistrarDevolucionUseCase(
    facturaRepository,
    devolucionVentaRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
  );
  const consultarAuditoriaUseCase = new ConsultarAuditoriaUseCase(auditoriaRepository);
  const exportarAuditoriaCsvUseCase = new ExportarAuditoriaCsvUseCase(auditoriaRepository);
  

  // Casos de uso de Categorías
  const listarCategoriasUseCase = new ListarCategoriasUseCase(categoriaRepository);
  const obtenerCategoriaPorIdUseCase = new ObtenerCategoriaPorIdUseCase(categoriaRepository);
  const crearCategoriaUseCase = new CrearCategoriaUseCase(categoriaRepository, auditoriaRepository);
  const editarCategoriaUseCase = new EditarCategoriaUseCase(categoriaRepository, auditoriaRepository);
  const inactivarCategoriaUseCase = new InactivarCategoriaUseCase(
    categoriaRepository,
    auditoriaRepository,
    productoRepository,
  );
  const reactivarCategoriaUseCase = new ReactivarCategoriaUseCase(categoriaRepository, auditoriaRepository);
  const cambiarEstadoCategoriaUseCase = new CambiarEstadoCategoriaUseCase(
    inactivarCategoriaUseCase,
    reactivarCategoriaUseCase,
  );

  // Casos de uso de Proveedores
  const listarProveedoresUseCase = new ListarProveedoresUseCase(proveedorRepository);
  const obtenerProveedorPorIdUseCase = new ObtenerProveedorPorIdUseCase(proveedorRepository);
  const crearProveedorUseCase = new CrearProveedorUseCase(proveedorRepository, auditoriaRepository);
  const editarProveedorUseCase = new EditarProveedorUseCase(proveedorRepository, auditoriaRepository);
  const inactivarProveedorUseCase = new InactivarProveedorUseCase(
    proveedorRepository,
    auditoriaRepository,
    productoRepository,
  );
  const reactivarProveedorUseCase = new ReactivarProveedorUseCase(proveedorRepository, auditoriaRepository);
  const cambiarEstadoProveedorUseCase = new CambiarEstadoProveedorUseCase(
    inactivarProveedorUseCase,
    reactivarProveedorUseCase,
  );

  // Casos de uso de Productos
  const listarProductosUseCase = new ListarProductosUseCase(productoRepository, resolverAlcanceSucursalUseCase);
  const obtenerProductoPorIdUseCase = new ObtenerProductoPorIdUseCase(productoRepository);
  const crearProductoUseCase = new CrearProductoUseCase(
    productoRepository,
    categoriaRepository,
    proveedorRepository,
    auditoriaRepository,
  );
  const editarProductoUseCase = new EditarProductoUseCase(
    productoRepository,
    categoriaRepository,
    proveedorRepository,
    auditoriaRepository,
  );
  const inactivarProductoUseCase = new InactivarProductoUseCase(productoRepository, auditoriaRepository);
  const reactivarProductoUseCase = new ReactivarProductoUseCase(productoRepository, auditoriaRepository);
  const cambiarEstadoProductoUseCase = new CambiarEstadoProductoUseCase(
    inactivarProductoUseCase,
    reactivarProductoUseCase,
  );
  const consultarHistorialPreciosUseCase = new ConsultarHistorialPreciosUseCase(
    productoRepository,
    auditoriaRepository,
  );
  const importarProductosUseCase = new ImportarProductosUseCase(
    productoRepository,
    categoriaRepository,
    proveedorRepository,
    auditoriaRepository,
  );

  const registrarEntradaInventarioUseCase = new RegistrarEntradaInventarioUseCase(
    movimientoInventarioRepository,
    productoRepository,
    sucursalRepository,
    proveedorRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const registrarSalidaInventarioUseCase = new RegistrarSalidaInventarioUseCase(
    movimientoInventarioRepository,
    productoRepository,
    sucursalRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const consultarKardexUseCase = new ConsultarKardexUseCase(
    movimientoInventarioRepository,
    resolverAlcanceSucursalUseCase,
  );
  const listarEntradasUseCase = new ListarEntradasInventarioUseCase(
    movimientoInventarioRepository,
    resolverAlcanceSucursalUseCase,
  );
  const obtenerEntradaPorIdUseCase = new ObtenerEntradaInventarioPorIdUseCase(
    movimientoInventarioRepository,
    resolverAlcanceSucursalUseCase,
  );
  const anularEntradaUseCase = new AnularEntradaInventarioUseCase(
    movimientoInventarioRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const ajustarInventarioUseCase = new AjustarInventarioUseCase(
    movimientoInventarioRepository,
    productoRepository,
    sucursalRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const transferirMercanciaUseCase = new TransferirMercanciaUseCase(
    movimientoInventarioRepository,
    productoRepository,
    sucursalRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const listarSucursalesDestinoTransferenciaUseCase =
    new ListarSucursalesDestinoTransferenciaUseCase(sucursalRepository);
  const listarMovimientosTransferenciaUseCase =
    new ListarMovimientosTransferenciaUseCase(
      movimientoInventarioRepository,
      sucursalRepository,
      resolverAlcanceSucursalUseCase,
    );
  const configurarStockMinimoUseCase = new ConfigurarStockMinimoUseCase(
    inventarioSucursalRepository,
    productoRepository,
    sucursalRepository,
    auditoriaRepository,
    resolverAlcanceSucursalUseCase,
  );
  const consultarStockSucursalUseCase = new ConsultarStockSucursalUseCase(
    inventarioSucursalRepository,
    productoRepository,
    sucursalRepository,
    resolverAlcanceSucursalUseCase,
  );
  const listarStockSucursalUseCase = new ListarStockSucursalUseCase(
    inventarioSucursalRepository,
    resolverAlcanceSucursalUseCase,
  );
  const exportarProductosCsvUseCase = new ExportarProductosCsvUseCase(productoRepository);
  const exportarKardexCsvUseCase = new ExportarKardexCsvUseCase(
    movimientoInventarioRepository,
    resolverAlcanceSucursalUseCase,
  );

  // Casos de uso de Logística (Activos fijos)
  const crearCategoriaActivoUseCase = new CrearCategoriaActivoUseCase(categoriaActivoRepository, auditoriaRepository);
  const listarCategoriasActivosUseCase = new ListarCategoriasActivosUseCase(categoriaActivoRepository);
  const editarCategoriaActivoUseCase = new EditarCategoriaActivoUseCase(categoriaActivoRepository, auditoriaRepository);
  const cambiarEstadoCategoriaActivoUseCase = new CambiarEstadoCategoriaActivoUseCase(categoriaActivoRepository, auditoriaRepository);
  const crearActivoUseCase = new CrearActivoUseCase(
    activoRepository,
    categoriaActivoRepository,
    sucursalRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const editarActivoUseCase = new EditarActivoUseCase(
    activoRepository,
    categoriaActivoRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const listarActivosUseCase = new ListarActivosUseCase(activoRepository, resolverAlcanceSucursalUseCase);
  const darBajaActivoUseCase = new DarBajaActivoUseCase(activoRepository, resolverAlcanceSucursalUseCase, auditoriaRepository);
  const asignarActivoEmpleadoUseCase = new AsignarActivoEmpleadoUseCase(
    activoRepository,
    asignacionActivoRepository,
    empleadoRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const asignarActivoAreaUseCase = new AsignarActivoAreaUseCase(
    activoRepository,
    asignacionActivoRepository,
    areaRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const devolverActivoUseCase = new DevolverActivoUseCase(
    activoRepository,
    asignacionActivoRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const consultarHistorialAsignacionesUseCase = new ConsultarHistorialAsignacionesUseCase(
    activoRepository,
    asignacionActivoRepository,
    resolverAlcanceSucursalUseCase,
  );
  const registrarMantenimientoUseCase = new RegistrarMantenimientoUseCase(
    activoRepository,
    mantenimientoActivoRepository,
    proveedorRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const finalizarMantenimientoUseCase = new FinalizarMantenimientoUseCase(
    activoRepository,
    mantenimientoActivoRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );
  const listarMantenimientosUseCase = new ListarMantenimientosUseCase(
    mantenimientoActivoRepository,
    resolverAlcanceSucursalUseCase,
  );
  const consultarHistorialMantenimientosUseCase = new ConsultarHistorialMantenimientosUseCase(
    activoRepository,
    mantenimientoActivoRepository,
    resolverAlcanceSucursalUseCase,
  );
  const consultarActivoUseCase = new ConsultarActivoUseCase(
    activoRepository,
    asignacionActivoRepository,
    mantenimientoActivoRepository,
    resolverAlcanceSucursalUseCase,
  );

  const topeCreditoB2B = leerEnteroPositivo(
    getEnv('CREDITO_B2B_TOPE_MAXIMO'),
    EvaluadorCreditoB2B.TOPE_POLITICA_DEFAULT,
    'CREDITO_B2B_TOPE_MAXIMO',
  );
  const registrarClienteUseCase = new RegistrarClienteUseCase(
    clienteRepository,
    auditoriaRepository,
    alertaAdminRepository,
    sucursalOperadorRepository,
    topeCreditoB2B,
    true,
  );
  const actualizarClienteUseCase = new ActualizarClienteUseCase(clienteRepository, auditoriaRepository);
  const obtenerClientePorIdUseCase = new ObtenerClientePorIdUseCase(clienteRepository);
  const buscarClientesUseCase = new BuscarClientesUseCase(clienteRepository);
  const simularCreditoB2BUseCase = new SimularCreditoClienteB2BUseCase(topeCreditoB2B);
  const decidirCreditoClienteB2BUseCase = new DecidirCreditoClienteB2BUseCase(
    clienteRepository,
    auditoriaRepository,
    solicitudCreditoB2BRepository,
  );
  const listarCreditosPendientesUseCase = new ListarCreditosPendientesUseCase(clienteRepository);

  const crearCotizacionB2BUseCase = new CrearCotizacionB2BUseCase(
    cotizacionB2BRepository,
    clienteRepository,
    sucursalOperadorRepository,
    auditoriaRepository,
    alertaAdminRepository,
    carteraRepository,
    productoRepository,
    configuracionFiscalB2B,
  );
  const listarCotizacionesB2BUseCase = new ListarCotizacionesB2BUseCase(
    cotizacionB2BRepository,
    resolverAlcanceSucursalUseCase,
  );
  const obtenerCotizacionB2BUseCase = new ObtenerCotizacionB2BUseCase(
    cotizacionB2BRepository,
    resolverAlcanceSucursalUseCase,
  );
  const avalarCotizacionB2BUseCase = new AvalarCotizacionB2BUseCase(
    cotizacionB2BRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
    clienteRepository,
    carteraRepository,
  );

  const centralRiesgoGateway = new MockCentralRiesgoAdapter();
  const pagareElectronicoGateway = new MockPagareElectronicoAdapter();
  const dianGateway = new MockDianService({
    nitEmisor: getEnv('DIAN_NIT_EMISOR'),
    razonSocialEmisor: getEnv('DIAN_RAZON_SOCIAL_EMISOR'),
    prefijo: getEnv('DIAN_PREFIJO_FE'),
    resolucionDian: getEnv('DIAN_RESOLUCION_FE'),
    claveTecnica: getEnv('DIAN_CLAVE_TECNICA'),
    ambiente: getEnv('DIAN_AMBIENTE') === '1' ? '1' : '2',
  });

  const emitirFacturaElectronicaDianUseCase = new EmitirFacturaElectronicaDianUseCase(
    facturaRepository,
    clienteRepository,
    facturaElectronicaRepository,
    dianGateway,
    auditoriaRepository,
  );
  const obtenerFacturaElectronicaDianUseCase = new ObtenerFacturaElectronicaDianUseCase(
    facturaRepository,
    facturaElectronicaRepository,
    carteraRepository,
  );
  const registrarEventoRadianUseCase = new RegistrarEventoRadianUseCase(
    facturaRepository,
    facturaElectronicaRepository,
    dianGateway,
    auditoriaRepository,
    carteraRepository,
  );
  const evaluarUnderwritingCreditoB2BUseCase = new EvaluarUnderwritingCreditoB2BUseCase(
    clienteRepository,
    solicitudCreditoB2BRepository,
    centralRiesgoGateway,
    pagareElectronicoGateway,
    auditoriaRepository,
    carteraRepository,
  );
  const firmarPagareElectronicoUseCase = new FirmarPagareElectronicoUseCase(
    solicitudCreditoB2BRepository,
    clienteRepository,
    pagareElectronicoGateway,
    auditoriaRepository,
  );
  const enviarAvisoPrevioLey2157UseCase = new EnviarAvisoPrevioLey2157UseCase(
    carteraRepository,
    clienteRepository,
    auditoriaRepository,
  );
  const simularPasoTiempoCreditoUseCase = new SimularPasoTiempoCreditoUseCase(
    carteraRepository,
    clienteRepository,
    auditoriaRepository,
    facturaElectronicaRepository,
    registrarEventoRadianUseCase,
    sandboxDemoActivo,
  );

  const facturarCotizacionB2BUseCase = new FacturarCotizacionB2BUseCase(
    cotizacionB2BRepository,
    crearFacturaUseCase,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
    emitirFacturaElectronicaDianUseCase,
  );
  const actualizarEstadoPedidoB2BUseCase = new ActualizarEstadoPedidoB2BUseCase(
    cotizacionB2BRepository,
    resolverAlcanceSucursalUseCase,
    auditoriaRepository,
  );

  const listarEmpresasB2BUseCase = new ListarEmpresasB2BUseCase(
    clienteRepository,
    carteraRepository,
    sucursalOperadorRepository,
    solicitudCreditoB2BRepository,
  );
  const obtenerEmpresaB2BDetalleUseCase = new ObtenerEmpresaB2BDetalleUseCase(
    clienteRepository,
    carteraRepository,
    sucursalOperadorRepository,
    solicitudCreditoB2BRepository,
  );
  const listarCarteraUseCase = new ListarCarteraUseCase(
    carteraRepository,
    sucursalOperadorRepository,
  );
  const listarEmpresasEnMoraUseCase = new ListarEmpresasEnMoraUseCase(
    clienteRepository,
    carteraRepository,
    sucursalOperadorRepository,
  );
  const registrarAbonoCreditoUseCase = new RegistrarAbonoCreditoUseCase(
    carteraRepository,
    auditoriaRepository,
  );
  const avisarPagoCreditoUseCase = new AvisarPagoCreditoUseCase(
    carteraRepository,
    auditoriaRepository,
  );
  const resolverAvisoPagoUseCase = new ResolverAvisoPagoUseCase(
    carteraRepository,
    auditoriaRepository,
  );
  const listarAvisosPagoUseCase = new ListarAvisosPagoUseCase(
    carteraRepository,
    sucursalOperadorRepository,
  );

  const logMcpToolRepository = new DrizzleLogMcpToolRepository(db);
  const registrarLogMcpToolUseCase = new RegistrarLogMcpToolUseCase(logMcpToolRepository);
  const consultarLogsMcpToolsUseCase = new ConsultarLogsMcpToolsUseCase(logMcpToolRepository);

  const mcpHttpClient = new McpHttpClient(getEnv('MCP_SERVER_URL'));
  const asistenteService = new GeminiAsistenteService({
    apiKey: getEnv('GEMINI_API_KEY'),
    modelName: getEnv('GEMINI_MODEL'),
    mcpServerUrl: getEnv('MCP_SERVER_URL'),
    mcpToolClient: mcpHttpClient,
  });
  const conversarConAsistenteUseCase = new ConversarConAsistenteUseCase(asistenteService);
  const confirmarOperacionMcpUseCase = new ConfirmarOperacionMcpUseCase(mcpHttpClient);
  const ejecutarConsultaRapidaMcpUseCase = new EjecutarConsultaRapidaMcpUseCase(mcpHttpClient);

  return {
    autenticacion: {
      login: loginUseCase,
      logout: logoutUseCase,
      validarPermiso: validarPermisoUseCase,
      renovarToken: renovarTokenUseCase,
      resolverAlcanceSucursal: resolverAlcanceSucursalUseCase,
      configurar2FA: configurar2FAUseCase,
      activar2FA: activar2FAUseCase,
      verificar2FALogin: verificar2FALoginUseCase,
      desactivar2FA: desactivar2FAUseCase,
      solicitarRecuperacionPassword: solicitarRecuperacionPasswordUseCase,
      validarTokenPasswordReset: validarTokenPasswordResetUseCase,
      restablecerPassword: restablecerPasswordUseCase,
      forgotPassword: forgotPasswordUseCase,
      verifyCode: verifyCodeUseCase,
      resetPassword: resetPasswordUseCase,
      obtenerSesionActual: obtenerSesionActualUseCase,
    },

    administracion: {
      listarSucursales: listarSucursalesUseCase,
      obtenerDetalleSucursal: obtenerDetalleSucursalUseCase,
      crearSucursal: crearSucursalUseCase,
      editarSucursal: editarSucursalUseCase,
      listarAreasPorSucursal: listarAreasPorSucursalUseCase,
      crearArea: crearAreaUseCase,
      editarArea: editarAreaUseCase,
      eliminarArea: eliminarAreaUseCase,
      listarEmpleados: listarEmpleadosUseCase,
      obtenerEmpleadoPorId: obtenerEmpleadoPorIdUseCase,
      editarEmpleado: editarEmpleadoUseCase,
      listarUsuarios: listarUsuariosUseCase,
      listarRoles: listarRolesUseCase,
      crearUsuario: crearUsuarioUseCase,
      cambiarRolUsuario: cambiarRolUsuarioUseCase,
      cambiarEstadoUsuario: cambiarEstadoUsuarioUseCase,
      consultarAuditoria: consultarAuditoriaUseCase,
      exportarAuditoriaCsv: exportarAuditoriaCsvUseCase,
      restablecerPasswordUsuario: restablecerPasswordUsuarioUseCase,
      consultarAlertasStock: consultarAlertasStockUseCase,
      asignarSucursalesUsuario: asignarSucursalesUsuarioUseCase,
      obtenerSucursalesUsuario: obtenerSucursalesUsuarioUseCase,
      registrarAumentoSalario: registrarAumentoSalarioUseCase,
      consultarHistorialSalarios: consultarHistorialSalariosUseCase,
      crearAlertaAdmin: crearAlertaAdminUseCase,
      listarAlertasAdmin: listarAlertasAdminUseCase,
      atenderAlertaAdmin: atenderAlertaAdminUseCase,
      consultarMetricasGanancias: new ConsultarMetricasGananciasUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarTendenciasVentas: new ConsultarTendenciasVentasUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarRendimientoSucursales: new ConsultarRendimientoSucursalesUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarRankingProductos: new ConsultarRankingProductosUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarComparativoInventario: new ConsultarComparativoInventarioUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarResumenDashboard: new ConsultarResumenDashboardUseCase(
        metricasAdminRepository,
        metricasAdminRepository,
      ),
      consultarRankingVendedores: new ConsultarRankingVendedoresUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarVentasPorMetodoPago: new ConsultarVentasPorMetodoPagoUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      consultarDevolucionesAnulaciones: new ConsultarDevolucionesAnulacionesUseCase(
        resolverAlcanceSucursalUseCase,
        metricasAdminRepository,
      ),
      compararSucursales: new CompararSucursalesUseCase(
        resolverAlcanceSucursalUseCase,
        new ConsultarRendimientoSucursalesUseCase(
          resolverAlcanceSucursalUseCase,
          metricasAdminRepository,
        ),
        listarEmpleadosUseCase,
        consultarAlertasStockUseCase,
      ),
      generarReporteVentas: new GenerarReporteVentasUseCase(
        resolverAlcanceSucursalUseCase,
        reportesAdminRepository,
      ),
      generarReporteProductos: new GenerarReporteProductosUseCase(
        resolverAlcanceSucursalUseCase,
        reportesAdminRepository,
      ),
      generarReporteInventario: new GenerarReporteInventarioUseCase(
        resolverAlcanceSucursalUseCase,
        reportesAdminRepository,
      ),
      exportarReporteCsv: new ExportarReporteCsvUseCase(
        new GenerarReporteVentasUseCase(resolverAlcanceSucursalUseCase, reportesAdminRepository),
        new GenerarReporteProductosUseCase(resolverAlcanceSucursalUseCase, reportesAdminRepository),
        new GenerarReporteInventarioUseCase(resolverAlcanceSucursalUseCase, reportesAdminRepository),
      ),
    },
    inventario: {
      listarCategorias: listarCategoriasUseCase,
      obtenerCategoriaPorId: obtenerCategoriaPorIdUseCase,
      crearCategoria: crearCategoriaUseCase,
      editarCategoria: editarCategoriaUseCase,
      inactivarCategoria: inactivarCategoriaUseCase,
      reactivarCategoria: reactivarCategoriaUseCase,
      cambiarEstadoCategoria: cambiarEstadoCategoriaUseCase,
      listarProveedores: listarProveedoresUseCase,
      obtenerProveedorPorId: obtenerProveedorPorIdUseCase,
      crearProveedor: crearProveedorUseCase,
      editarProveedor: editarProveedorUseCase,
      inactivarProveedor: inactivarProveedorUseCase,
      reactivarProveedor: reactivarProveedorUseCase,
      cambiarEstadoProveedor: cambiarEstadoProveedorUseCase,
      listarProductos: listarProductosUseCase,
      obtenerProductoPorId: obtenerProductoPorIdUseCase,
      crearProducto: crearProductoUseCase,
      editarProducto: editarProductoUseCase,
      inactivarProducto: inactivarProductoUseCase,
      reactivarProducto: reactivarProductoUseCase,
      cambiarEstadoProducto: cambiarEstadoProductoUseCase,
      registrarEntrada: registrarEntradaInventarioUseCase,
      registrarSalida: registrarSalidaInventarioUseCase,
      consultarKardex: consultarKardexUseCase,
      configurarStockMinimo: configurarStockMinimoUseCase,
      consultarStockSucursal: consultarStockSucursalUseCase,
      listarStockSucursal: listarStockSucursalUseCase,
      consultarHistorialPrecios: consultarHistorialPreciosUseCase,
      listarEntradas: listarEntradasUseCase,
      obtenerEntradaPorId: obtenerEntradaPorIdUseCase,
      anularEntrada: anularEntradaUseCase,
      ajustarInventario: ajustarInventarioUseCase,
      transferirMercancia: transferirMercanciaUseCase,
      listarSucursalesDestinoTransferencia: listarSucursalesDestinoTransferenciaUseCase,
      listarMovimientosTransferencia: listarMovimientosTransferenciaUseCase,
      importarProductos: importarProductosUseCase,
      exportarProductosCsv: exportarProductosCsvUseCase,
      exportarKardexCsv: exportarKardexCsvUseCase,
    },
    facturacion: {
      registrarCliente: registrarClienteUseCase,
      actualizarCliente: actualizarClienteUseCase,
      obtenerClientePorId: obtenerClientePorIdUseCase,
      buscarClientes: buscarClientesUseCase,
      simularCreditoB2B: simularCreditoB2BUseCase,
      decidirCreditoClienteB2B: decidirCreditoClienteB2BUseCase,
      listarCreditosPendientes: listarCreditosPendientesUseCase,
      abrirTurnoCaja: abrirTurnoCajaUseCase,
      cerrarTurnoCaja: cerrarTurnoCajaUseCase,
      cerrarTurnoAdministrativo: cerrarTurnoAdministrativoUseCase,
      consultarHistorialTurnos: consultarHistorialTurnosUseCase,
      obtenerCorteTurno: obtenerCorteTurnoUseCase,
      obtenerTurnoActual: obtenerTurnoActualUseCase,
      listarTurnosAbiertos: listarTurnosAbiertosUseCase,
      crearFactura: crearFacturaUseCase,
      listarFacturas: listarFacturasUseCase,
      obtenerFacturaPorId: obtenerFacturaPorIdUseCase,
      emitirAlertaFacturacion: emitirAlertaFacturacionUseCase,
      anularFactura: anularFacturaUseCase,
      registrarDevolucion: registrarDevolucionUseCase,
      crearCotizacionB2B: crearCotizacionB2BUseCase,
      listarCotizacionesB2B: listarCotizacionesB2BUseCase,
      obtenerCotizacionB2B: obtenerCotizacionB2BUseCase,
      avalarCotizacionB2B: avalarCotizacionB2BUseCase,
      facturarCotizacionB2B: facturarCotizacionB2BUseCase,
      actualizarEstadoPedidoB2B: actualizarEstadoPedidoB2BUseCase,
      listarEmpresasB2B: listarEmpresasB2BUseCase,
      obtenerEmpresaB2BDetalle: obtenerEmpresaB2BDetalleUseCase,
      listarCartera: listarCarteraUseCase,
      listarEmpresasEnMora: listarEmpresasEnMoraUseCase,
      registrarAbonoCredito: registrarAbonoCreditoUseCase,
      avisarPagoCredito: avisarPagoCreditoUseCase,
      resolverAvisoPago: resolverAvisoPagoUseCase,
      listarAvisosPago: listarAvisosPagoUseCase,
      evaluarUnderwritingCreditoB2B: evaluarUnderwritingCreditoB2BUseCase,
      firmarPagareElectronico: firmarPagareElectronicoUseCase,
      emitirFacturaElectronicaDian: emitirFacturaElectronicaDianUseCase,
      obtenerFacturaElectronicaDian: obtenerFacturaElectronicaDianUseCase,
      registrarEventoRadian: registrarEventoRadianUseCase,
      enviarAvisoPrevioLey2157: enviarAvisoPrevioLey2157UseCase,
      simularPasoTiempoCredito: simularPasoTiempoCreditoUseCase,
      configuracionFiscal: { ...configuracionFiscalB2B, simuladorTiempoActivo: sandboxDemoActivo },
    },  
    logistica: {
      crearCategoriaActivo: crearCategoriaActivoUseCase,
      listarCategoriasActivos: listarCategoriasActivosUseCase,
      editarCategoriaActivo: editarCategoriaActivoUseCase,
      cambiarEstadoCategoriaActivo: cambiarEstadoCategoriaActivoUseCase,
      crearActivo: crearActivoUseCase,
      editarActivo: editarActivoUseCase,
      listarActivos: listarActivosUseCase,
      darBajaActivo: darBajaActivoUseCase,
      asignarActivoEmpleado: asignarActivoEmpleadoUseCase,
      asignarActivoArea: asignarActivoAreaUseCase,
      devolverActivo: devolverActivoUseCase,
      consultarHistorialAsignaciones: consultarHistorialAsignacionesUseCase,
      registrarMantenimiento: registrarMantenimientoUseCase,
      finalizarMantenimiento: finalizarMantenimientoUseCase,
      listarMantenimientos: listarMantenimientosUseCase,
      consultarHistorialMantenimientos: consultarHistorialMantenimientosUseCase,
      consultarActivo: consultarActivoUseCase,
    },
    mcp: {
      registrarLog: registrarLogMcpToolUseCase,
      consultarLogs: consultarLogsMcpToolsUseCase,
    },
    asistente: {
      conversar: conversarConAsistenteUseCase,
      confirmarOperacion: confirmarOperacionMcpUseCase,
      ejecutarConsultaRapida: ejecutarConsultaRapidaMcpUseCase,
    },
    suscripciones: {
      registrarCuenta: new RegistrarCuentaUseCase(cuentaRepository, passwordHasher, tokenCuentaService, analizadorLogo),
      iniciarSesionCuenta: new IniciarSesionCuentaUseCase(cuentaRepository, passwordHasher, tokenCuentaService),
      obtenerMiCuenta: new ObtenerMiCuentaUseCase(cuentaRepository, suscripcionRepository, planRepository),
      listarPlanes: new ListarPlanesUseCase(planRepository),
      tokenCuenta: tokenCuentaService,
      iniciarPago: new IniciarPagoUseCase(cuentaRepository, planRepository, pagoRepository, pasarelaSimulada),
      confirmarPago: new ConfirmarPagoUseCase(cuentaRepository, planRepository, pagoRepository, suscripcionRepository, pasarelaSimulada, {
        crear: async (datos) => {
          const creada = await aprovisionadorEmpresas.crear(datos);
          resolutorEmpresas.invalidar(creada.empresaId);
          return { empresaId: creada.empresaId };
        },
        ajustarRolDueno: (empresaId, email, rolNombre) => aprovisionadorEmpresas.ajustarRolDueno(empresaId, email, rolNombre),
        invalidarCaches: (empresaId) => {
          resolutorEmpresas.invalidar(empresaId);
          topePermisosPlan.invalidar(empresaId);
        },
      } satisfies IAprovisionadorEmpresas),
      pasarelaSimulada,
      consultarPago: new ConsultarPagoUseCase(pagoRepository, planRepository),
      actualizarLogo: new ActualizarLogoCuentaUseCase(cuentaRepository, analizadorLogo),
      actualizarLogoEmpresa: new ActualizarLogoEmpresaUseCase(marcaEmpresaRepository, analizadorLogo, auditoriaRepository),
      obtenerMarcaEmpresa: new ObtenerMarcaEmpresaUseCase(marcaEmpresaRepository),
      logoDeCuenta: (cuentaId) => cuentaRepository.obtenerLogo(cuentaId),
      logoDeEmpresa: (empresaId) => marcaEmpresaRepository.obtenerLogo(empresaId),
      emitirSesionDueno: async (empresaId, email) => {
        const contexto = await resolutorEmpresas.porId(empresaId);
        if (!contexto) return null;
        return ejecutarConEmpresa(contexto, async () => {
          const usuario = await usuarioRepository.findByEmail(email);
          return usuario ? tokenService.generarTokens(usuario.id, usuario.rolId) : null;
        });
      },
    },
    multiempresa: {
      ejecutarConEmpresa,
      contextoPorDefecto,
      empresaPorId: (empresaId) => resolutorEmpresas.porId(empresaId),
      empresaDesdeEmail: (email) => resolutorEmpresas.porEmail(email),
      aprovisionarEmpresa: async (datos) => {
        const creada = await aprovisionadorEmpresas.crear(datos);
        resolutorEmpresas.invalidar(creada.empresaId);
        return creada;
      },
      planVigente: (empresaId) => topePermisosPlan.planVigente(empresaId),
      invalidarCaches: (empresaId) => {
        resolutorEmpresas.invalidar(empresaId);
        topePermisosPlan.invalidar(empresaId);
      },
      empresaActual: () => obtenerEmpresaIdActual() ?? contextoPorDefecto().empresaId,
      empresaDesdeToken: async (accessToken) => {
        try {
          const payload = await tokenService.validarAccessToken(accessToken);
          return payload.empresaId ? await resolutorEmpresas.porId(payload.empresaId) : null;
        } catch {
          return null;
        }
      },
    },
  };
}
