'use client';

/**
 * pos/page.tsx — Vista Principal de la Terminal Punto de Venta (POS) para el rol Cajero.
 *
 * Responsabilidades:
 * 1. Proteger la ruta para usuarios autenticados con rol Cajero (rolId === 3) o SuperAdmin (rolId === 1).
 * 2. Gestionar el ciclo completo de venta de mostrador:
 *    Apertura de Turno -> Selección/Creación de Cliente -> Escaneo/Catálogo -> Carrito -> Cobro -> Ticket Térmico.
 * 3. Habilitar atajos de teclado de alta velocidad (F2, F4, F8, F9, ESC).
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, LogOut, AlertTriangle, X, Loader2 } from 'lucide-react';
import { useAuth } from '@/features/autenticacion';
import { MarcaDeAgua } from '@/features/marca';
import {
  usePosTurno,
  usePosVenta,
  usePosClientes,
  usePosCobro,
  PosHeader,
  PosTurnoModal,
  PosCatalogo,
  PosCarrito,
  PosCobroModal,
  PosTicketModal,
  PosClienteModal,
  PosAlertModal,
  PosHistorialDrawer,
  PosShortcutsBar,
  PosContenedorCarrito,
  PosBarraCarritoMovil,
  type FacturaDto,
  type ProductoPos,
} from '@/features/facturacion';

export default function PosPage() {
  const router = useRouter();
  const { usuario, isAuthenticated, isLoading: isAuthLoading, logout } = useAuth();

  // Hooks de dominio POS
  const {
    turnoActivo,
    tieneTurnoAbierto,
    isLoading: isTurnoLoading,
    isSubmitting: isTurnoSubmitting,
    error: errorTurno,
    limpiarError: limpiarErrorTurno,
    ventasEfectivoTurno,
    ventasOtrosMediosTurno,
    cantidadFacturasTurno,
    efectivoEsperadoEnCaja,
    abrirTurno,
    cerrarTurno,
    registrarVentaEnTurno,
  } = usePosTurno();

  const {
    items,
    errorStock,
    limpiarErrorStock,
    totales,
    agregarProducto,
    actualizarCantidad,
    eliminarItem,
    limpiarCarrito,
  } = usePosVenta();

  const {
    clienteSeleccionado,
    clientesEncontrados,
    terminoBusqueda,
    setTerminoBusqueda,
    terminoValido,
    busquedaRealizada,
    isBuscando,
    isCreando,
    error: errorClientes,
    limpiarError: limpiarErrorClientes,
    seleccionarCliente,
    crearYSeleccionarCliente,
  } = usePosClientes();

  const {
    medioPagoSeleccionado,
    setMedioPagoSeleccionado,
    montoEfectivoRecibido,
    setMontoEfectivoRecibido,
    referenciaTarjeta,
    setReferenciaTarjeta,
    referenciaTransferencia,
    setReferenciaTransferencia,
    isEmitiendo,
    errorEmision,
    limpiarError: limpiarErrorCobro,
    ultimaFacturaEmitida,
    setUltimaFacturaEmitida,
    ultimoCambioEntregado,
    calcularCambio,
    calcularFaltante,
    esPagoValido,
    agregarDenominacionEfectivo,
    reiniciarFormularioCobro,
    confirmarYEmitirFactura,
  } = usePosCobro();

  // Estados de Modales y Cajones
  const [modalTurnoAbierto, setModalTurnoAbierto] = useState<boolean>(false);
  const [modalCobroAbierto, setModalCobroAbierto] = useState<boolean>(false);
  const [modalTicketAbierto, setModalTicketAbierto] = useState<boolean>(false);
  const [modalClienteAbierto, setModalClienteAbierto] = useState<boolean>(false);
  const [modalAlertaAbierto, setModalAlertaAbierto] = useState<boolean>(false);
  const [drawerHistorialAbierto, setDrawerHistorialAbierto] = useState<boolean>(false);
  const [catalogoKey, setCatalogoKey] = useState<number>(0);
  // Hoja inferior del carrito en móvil (< md); en tablet/escritorio el carrito es una columna fija
  const [carritoMovilAbierto, setCarritoMovilAbierto] = useState<boolean>(false);
  // Nombres de producto de la última venta cobrada (la factura devuelta por la API solo incluye productoId)
  const [nombresTicket, setNombresTicket] = useState<Record<string, string>>({});
  const [esTicketDeHistorial, setEsTicketDeHistorial] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Guardián de Autenticación y Rol
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated || !usuario) {
      router.replace('/login');
      return;
    }
    // Solo Cajero (3) o SuperAdmin (1) pueden operar la terminal POS
    if (usuario.rolId !== 3 && usuario.rolId !== 1) {
      if (usuario.rolId === 2) router.replace('/admin-sucursal');
      else if (usuario.rolId === 4) router.replace('/b2b');
      else router.replace('/');
    }
  }, [isAuthLoading, isAuthenticated, usuario, router]);

  // Si el cajero no tiene turno abierto al terminar de cargar, solicitar apertura automáticamente
  useEffect(() => {
    if (!isTurnoLoading && !tieneTurnoAbierto && isAuthenticated) {
      setModalTurnoAbierto(true);
    }
  }, [isTurnoLoading, tieneTurnoAbierto, isAuthenticated]);

  const handleFocusBusqueda = useCallback(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, []);

  const handleIniciarCobro = useCallback(() => {
    if (!tieneTurnoAbierto) {
      limpiarErrorTurno();
      setModalTurnoAbierto(true);
      return;
    }
    if (!totales.tieneItems) return;
    if (!clienteSeleccionado) {
      limpiarErrorClientes();
      setModalClienteAbierto(true);
      return;
    }
    limpiarErrorCobro();
    reiniciarFormularioCobro(0);
    setModalCobroAbierto(true);
  }, [
    tieneTurnoAbierto,
    totales.tieneItems,
    clienteSeleccionado,
    limpiarErrorTurno,
    limpiarErrorClientes,
    limpiarErrorCobro,
    reiniciarFormularioCobro,
  ]);

  const handleConfirmarCobro = async () => {
    if (!clienteSeleccionado) {
      setModalCobroAbierto(false);
      limpiarErrorClientes();
      setModalClienteAbierto(true);
      return;
    }
    try {
      const mapaNombres = Object.fromEntries(items.map((it) => [it.productoId, it.nombre]));
      const resultado = await confirmarYEmitirFactura({
        cliente: clienteSeleccionado,
        items,
        totalVenta: totales.total,
      });

      setNombresTicket(mapaNombres);
      setEsTicketDeHistorial(false);
      registrarVentaEnTurno(resultado.montoEfectivo, resultado.montoOtros);
      setModalCobroAbierto(false);
      setModalTicketAbierto(true);
      // Refrescar stock del catálogo tras descontar inventario
      setCatalogoKey((prev) => prev + 1);
    } catch {
      // El error queda visible en el modal de cobro
    }
  };

  const handleNuevaVentaTrasTicket = () => {
    setModalTicketAbierto(false);
    limpiarCarrito();
    reiniciarFormularioCobro(0);
    handleFocusBusqueda();
  };

  const handleVerTicketDesdeHistorial = (factura: FacturaDto) => {
    setUltimaFacturaEmitida(factura);
    setNombresTicket({});
    setEsTicketDeHistorial(true);
    setDrawerHistorialAbierto(false);
    setModalTicketAbierto(true);
  };

  const handleSeleccionarProducto = (producto: ProductoPos) => {
    agregarProducto(producto);
  };

  // Atajos globales de teclado (F2, F4, F8, F9, ESC)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleFocusBusqueda();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleIniciarCobro();
      } else if (e.key === 'F8') {
        e.preventDefault();
        setDrawerHistorialAbierto((prev) => !prev);
      } else if (e.key === 'F9') {
        e.preventDefault();
        setModalAlertaAbierto((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (modalCobroAbierto) setModalCobroAbierto(false);
        else if (modalClienteAbierto) setModalClienteAbierto(false);
        else if (modalAlertaAbierto) setModalAlertaAbierto(false);
        else if (drawerHistorialAbierto) setDrawerHistorialAbierto(false);
        else if (modalTicketAbierto) handleNuevaVentaTrasTicket();
        else if (modalTurnoAbierto && tieneTurnoAbierto) setModalTurnoAbierto(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  });

  if (isAuthLoading || !usuario) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg text-text font-sans">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <p className="text-xs text-text-muted uppercase tracking-widest">
            Iniciando Terminal POS Inventa...
          </p>
        </div>
      </div>
    );
  }

  // Nunca asumir sucursal 1 si el token no trae sucursalId (salvo SuperAdmin en modo inspección)
  const sucursalId = usuario.sucursalId ?? (usuario.rolId === 1 ? 1 : null);

  if (!sucursalId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg text-text p-6 font-sans">
        <div className="max-w-md w-full vidrio-fuerte rounded-2xl border border-border p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-300 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold font-titulos text-text">Sin sucursal asignada</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Tu cuenta de cajero no tiene una sucursal activa vinculada. Solicita al Super
              Administrador o al Administrador de Sucursal que asigne tu sede antes de operar la
              terminal POS.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace('/login');
            }}
            className="btn-3d btn-3d-neutro px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    );
  }

  const sucursalNombre = usuario.sucursalNombre || `Sucursal #${sucursalId}`;
  const cajeroNombre = usuario.nombre || usuario.email.split('@')[0];

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-bg text-text font-sans relative">
      {/* Marca de agua corporativa homologada con /admin-sucursal y /super-admin */}
      <MarcaDeAgua />

      {/* 1. Barra Superior Operativa */}
      <PosHeader
        cajeroNombre={cajeroNombre}
        sucursalNombre={sucursalNombre}
        turnoActivo={turnoActivo}
        efectivoEnCaja={efectivoEsperadoEnCaja}
        cantidadFacturas={cantidadFacturasTurno}
        onAbrirModalTurno={() => {
          limpiarErrorTurno();
          setModalTurnoAbierto(true);
        }}
        onAbrirHistorial={() => setDrawerHistorialAbierto(true)}
        onAbrirAlertaAdmin={() => setModalAlertaAbierto(true)}
        onLogout={() => {
          logout();
          router.replace('/login');
        }}
      />

      {/* Aviso flotante de stock insuficiente */}
      {errorStock && (
        <div className="mx-3 sm:mx-4 mt-2 px-4 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-600 dark:text-red-300 text-xs flex items-center justify-between animate-in fade-in duration-150 relative z-20">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorStock}</span>
          </div>
          <button
            type="button"
            onClick={limpiarErrorStock}
            aria-label="Cerrar alerta de stock"
            className="text-red-600 dark:text-red-300 hover:text-text ml-4 cursor-pointer shrink-0 inline-flex items-center justify-center pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:-my-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Área Central: Catálogo (Izquierda) + Carrito (Derecha) */}
      <main className={`flex-1 min-h-0 flex flex-col md:flex-row gap-3 lg:gap-3.5 p-3 lg:p-3.5 overflow-hidden relative ${carritoMovilAbierto ? 'z-40' : 'z-10'}`}>
        <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
          <PosCatalogo
            key={catalogoKey}
            sucursalId={sucursalId}
            onSeleccionarProducto={handleSeleccionarProducto}
            searchInputRef={searchInputRef}
            tieneTurnoAbierto={tieneTurnoAbierto}
            onAbrirModalTurno={() => {
              limpiarErrorTurno();
              setModalTurnoAbierto(true);
            }}
          />
        </div>

        <PosContenedorCarrito abierto={carritoMovilAbierto} onCerrar={() => setCarritoMovilAbierto(false)}>
        <PosCarrito
          items={items}
          cliente={clienteSeleccionado}
          onAbrirModalCliente={() => {
            setCarritoMovilAbierto(false);
            limpiarErrorClientes();
            setModalClienteAbierto(true);
          }}
          onActualizarCantidad={actualizarCantidad}
          onEliminarItem={eliminarItem}
          onLimpiarCarrito={limpiarCarrito}
          onIniciarCobro={() => {
            setCarritoMovilAbierto(false);
            handleIniciarCobro();
          }}
          totales={totales}
          tieneTurnoAbierto={tieneTurnoAbierto}
        />
        </PosContenedorCarrito>
      </main>

      {/* Barra inferior del carrito en móvil (< md) */}
      <PosBarraCarritoMovil
        cantidadArticulos={totales.cantidadArticulos}
        total={totales.total}
        tieneItems={totales.tieneItems}
        onAbrirCarrito={() => setCarritoMovilAbierto(true)}
        onCobrar={handleIniciarCobro}
      />

      {/* 3. Barra Inferior de Atajos */}
      <PosShortcutsBar
        onFocusBusqueda={handleFocusBusqueda}
        onAbrirCobro={handleIniciarCobro}
        onAbrirHistorial={() => setDrawerHistorialAbierto(true)}
        onAbrirAlerta={() => setModalAlertaAbierto(true)}
        onLimpiarOrden={limpiarCarrito}
      />

      {/* ====================================================================
          MODALES Y DRAWERS OPERATIVOS
          ==================================================================== */}

      <PosTurnoModal
        isOpen={modalTurnoAbierto}
        onClose={() => setModalTurnoAbierto(false)}
        turnoActivo={turnoActivo}
        sucursalNombre={sucursalNombre}
        ventasEfectivo={ventasEfectivoTurno}
        ventasOtros={ventasOtrosMediosTurno}
        cantidadFacturas={cantidadFacturasTurno}
        efectivoEsperado={efectivoEsperadoEnCaja}
        isSubmitting={isTurnoSubmitting}
        error={errorTurno}
        onAbrirTurno={abrirTurno}
        onCerrarTurno={cerrarTurno}
        esObligatorioAbrir={!tieneTurnoAbierto}
      />

      <PosCobroModal
        isOpen={modalCobroAbierto}
        onClose={() => setModalCobroAbierto(false)}
        totalVenta={totales.total}
        medioPago={medioPagoSeleccionado}
        onCambiarMedioPago={setMedioPagoSeleccionado}
        montoEfectivoRecibido={montoEfectivoRecibido}
        onCambiarMontoEfectivo={setMontoEfectivoRecibido}
        onAgregarDenominacion={agregarDenominacionEfectivo}
        referenciaTarjeta={referenciaTarjeta}
        onCambiarReferenciaTarjeta={setReferenciaTarjeta}
        referenciaTransferencia={referenciaTransferencia}
        onCambiarReferenciaTransferencia={setReferenciaTransferencia}
        cambioDevuelta={calcularCambio(totales.total)}
        faltanteEfectivo={calcularFaltante(totales.total)}
        esPagoValido={esPagoValido(totales.total)}
        isEmitiendo={isEmitiendo}
        errorEmision={errorEmision}
        onConfirmarCobro={handleConfirmarCobro}
      />

      <PosTicketModal
        isOpen={modalTicketAbierto}
        onClose={() => setModalTicketAbierto(false)}
        factura={ultimaFacturaEmitida}
        cliente={esTicketDeHistorial ? null : clienteSeleccionado}
        sucursalNombre={sucursalNombre}
        cambioEntregado={esTicketDeHistorial ? 0 : ultimoCambioEntregado}
        nombresProducto={nombresTicket}
        onNuevaVenta={handleNuevaVentaTrasTicket}
      />

      <PosClienteModal
        isOpen={modalClienteAbierto}
        onClose={() => setModalClienteAbierto(false)}
        clienteActual={clienteSeleccionado}
        onSeleccionarCliente={seleccionarCliente}
        onCrearCliente={crearYSeleccionarCliente}
        clientesEncontrados={clientesEncontrados}
        terminoBusqueda={terminoBusqueda}
        onCambiarTerminoBusqueda={setTerminoBusqueda}
        terminoValido={terminoValido}
        busquedaRealizada={busquedaRealizada}
        errorBusqueda={errorClientes}
        isBuscando={isBuscando}
        isCreando={isCreando}
      />

      <PosAlertModal
        isOpen={modalAlertaAbierto}
        onClose={() => setModalAlertaAbierto(false)}
        sucursalId={sucursalId}
        sucursalNombre={sucursalNombre}
      />

      <PosHistorialDrawer
        isOpen={drawerHistorialAbierto}
        onClose={() => setDrawerHistorialAbierto(false)}
        sucursalId={sucursalId}
        onVerTicket={handleVerTicketDesdeHistorial}
      />
    </div>
  );
}
