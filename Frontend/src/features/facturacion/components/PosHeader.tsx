'use client';

/**
 * PosHeader.tsx — Barra superior operativa de la Terminal Punto de Venta (POS).
 *
 * Incluye selector de apariencia (8 paletas + slider de transparencia) y botón
 * rápido de modo Claro/Oscuro homologados con el resto de paneles de Inventa.
 *
 * TODO (Backend RBAC): El rol cajero (rolId 3) no posee el permiso `administracion:gestionar-personal`
 * (`GET/PUT /administracion/empleados`), por lo que la cápsula del operador muestra sus datos de
 * sesión activa (`useAuth().usuario`). Cuando se habilite un endpoint de perfil propio para cajero
 * (ej. `GET/PUT /autenticacion/perfil`), conectar aquí el modal de edición de contacto.
 */

import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Building2,
  ReceiptText,
  Bell,
  Lock,
  KeyRound,
  LogOut,
  Clock,
} from 'lucide-react';
import { STORAGE_KEYS } from '@/lib/storage-keys';
import { SelectorPaleta } from '@/features/admin-sucursal/components/SelectorPaleta';
import { AvatarMarca } from '@/features/marca';
import type { TurnoCajaDto } from '../types/pos.types';
import { formatoCOP } from '../lib/pos.format';

interface PosHeaderProps {
  cajeroNombre: string;
  sucursalNombre: string;
  turnoActivo: TurnoCajaDto | null;
  efectivoEnCaja: number;
  cantidadFacturas: number;
  onAbrirModalTurno: () => void;
  onAbrirHistorial: () => void;
  onAbrirAlertaAdmin: () => void;
  onLogout: () => void;
}

export function PosHeader({
  cajeroNombre,
  sucursalNombre,
  turnoActivo,
  efectivoEnCaja,
  cantidadFacturas,
  onAbrirModalTurno,
  onAbrirHistorial,
  onAbrirAlertaAdmin,
  onLogout,
}: PosHeaderProps) {
  const tieneTurno = Boolean(turnoActivo && turnoActivo.estaAbierto);
  const [modo, setModo] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const m = (localStorage.getItem(STORAGE_KEYS.tema) as 'dark' | 'light') || 'dark';
    setModo(m);
  }, []);

  const alternarModo = () => {
    const nuevo = modo === 'dark' ? 'light' : 'dark';
    setModo(nuevo);
    const d = document.documentElement;
    if (nuevo === 'light') {
      d.classList.add('light');
      d.classList.remove('dark');
    } else {
      d.classList.add('dark');
      d.classList.remove('light');
    }
    localStorage.setItem(STORAGE_KEYS.tema, nuevo);
  };

  const horaApertura = turnoActivo?.fechaApertura
    ? new Date(turnoActivo.fechaApertura).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <header className="w-full px-4 sm:px-5 py-2.5 vidrio-fuerte border-b border-border flex flex-wrap items-center justify-between gap-x-3 gap-y-2 select-none relative z-30">
      {/* Lado Izquierdo: Identidad Inventa POS + Sede */}
      <div className="flex items-center gap-3 min-w-0 max-w-full">
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarMarca className="w-9 h-9 rounded-xl bg-brand-600 text-btn-primario-texto flex items-center justify-center font-titulos font-bold text-lg shadow-md shrink-0">
            I
          </AvatarMarca>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-titulos text-base font-bold tracking-tight text-text uppercase">
                INVENTA <span className="text-brand-500">POS</span>
              </span>
              <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-600 dark:text-brand-300 border border-brand-500/30">
                Terminal Caja
              </span>
            </div>
            <p className="text-xs text-text-muted flex items-center gap-1.5 min-w-0">
              <Building2 className="w-3 h-3 text-brand-500 shrink-0" />
              <span className="font-medium text-text truncate">{sucursalNombre}</span>
              <span>·</span>
              <span className="truncate">Operador: {cajeroNombre}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Centro: Estado del Turno e Indicadores Rápidos */}
      <div className="flex items-center gap-3">
        {tieneTurno ? (
          <div className="flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-300 uppercase tracking-wider">
                Turno Abierto
              </span>
            </div>

            {horaApertura && (
              <>
                <div className="h-4 w-px bg-border hidden md:block" />
                <div className="text-xs hidden md:flex items-center gap-1 text-text-muted">
                  <Clock className="w-3 h-3 text-emerald-500" />
                  <span className="font-mono tabular-nums">{horaApertura}</span>
                </div>
              </>
            )}

            <div className="h-4 w-px bg-border" />
            <div className="text-xs">
              <span className="text-text-muted mr-1">En Caja:</span>
              <span className="font-mono font-bold text-text tabular-nums">
                {formatoCOP(efectivoEnCaja)}
              </span>
            </div>
            <div className="h-4 w-px bg-border hidden sm:block" />
            <div className="text-xs hidden sm:block">
              <span className="text-text-muted mr-1">Ventas:</span>
              <span className="font-mono font-bold text-brand-600 dark:text-brand-300 tabular-nums">
                {cantidadFacturas}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl superficie-control">
            <span className="w-2 h-2 rounded-full bg-text-muted" />
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              Turno No Iniciado
            </span>
          </div>
        )}
      </div>

      {/* Lado Derecho: Apariencia + Tema + Acciones Operativas */}
      <div className="flex items-center gap-2">
        {/* Selector de Paleta + Transparencia (idéntico al panel Admin) */}
        <SelectorPaleta />

        {/* Botón Modo Claro / Oscuro */}
        <button
          type="button"
          onClick={alternarModo}
          className="superficie-control rounded-xl p-2 text-text-muted hover:text-text transition-colors cursor-pointer inline-flex items-center justify-center pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          title={modo === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          aria-label="Cambiar tema de color"
        >
          {modo === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-brand-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-brand-500" />
          )}
        </button>

        {/* Botón Historial Facturas */}
        <button
          type="button"
          onClick={onAbrirHistorial}
          className="px-3 py-1.5 rounded-xl superficie-control text-xs font-medium text-text transition-colors flex items-center justify-center gap-1.5 cursor-pointer pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          title="Ver facturas emitidas en el turno (F8)"
          aria-label="Facturas emitidas"
        >
          <ReceiptText className="w-3.5 h-3.5 text-brand-500" />
          <span className="hidden md:inline">Facturas</span>
          <span className="text-[10px] text-text-muted font-mono hidden lg:inline">[F8]</span>
        </button>

        {/* Botón Alerta a Admin de Sucursal */}
        <button
          type="button"
          onClick={onAbrirAlertaAdmin}
          className="px-3 py-1.5 rounded-xl superficie-control hover:border-brand-500/40 text-xs font-medium text-text hover:text-brand-600 dark:hover:text-brand-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          title="Enviar alerta operativa al Administrador de Sucursal (F9)"
          aria-label="Alertar al administrador"
        >
          <Bell className="w-3.5 h-3.5 text-brand-500" />
          <span className="hidden md:inline">Alertar</span>
          <span className="text-[10px] text-text-muted font-mono hidden lg:inline">[F9]</span>
        </button>

        {/* Botón Abrir / Cerrar Turno */}
        <button
          type="button"
          onClick={onAbrirModalTurno}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap pointer-coarse:min-h-11 ${
            tieneTurno
              ? 'bg-red-500/12 hover:bg-red-500/22 text-red-600 dark:text-red-300 border border-red-500/30'
              : 'btn-3d btn-3d-panel'
          }`}
        >
          {tieneTurno ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>Cerrar Turno</span>
            </>
          ) : (
            <>
              <KeyRound className="w-3.5 h-3.5" />
              <span>Abrir Turno</span>
            </>
          )}
        </button>

        {/* Salir */}
        <button
          type="button"
          onClick={onLogout}
          className="px-2.5 py-1.5 rounded-xl superficie-control hover:bg-red-500/15 hover:text-red-500 hover:border-red-500/30 text-xs text-text-muted transition-colors cursor-pointer inline-flex items-center justify-center gap-1 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Salir</span>
        </button>
      </div>
    </header>
  );
}
