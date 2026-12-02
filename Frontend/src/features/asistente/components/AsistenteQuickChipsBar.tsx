'use client';

import React, { useEffect, useState } from 'react';
import { PERMISSIONS } from '@inventa/contracts';
import { Play, Sparkles, X } from 'lucide-react';
import { Button3D } from '@/components/ui';
import { usePermissions } from '@/features/autenticacion';
import { sucursalesService } from '@/features/administracion/api';
import type { Sucursal } from '@/features/administracion/types';
import { Tarjeta } from '@/features/admin-sucursal/components/Tarjeta';
import {
  CHIPS_ASISTENTE_CATALOGO,
  CHIPS_CATEGORIAS,
  RANGOS_RAPIDOS_ASISTENTE,
  type AsistenteChipConfig,
  type ChipCategoria,
  type RangoRapidoId,
} from '../data/chips.config';

interface AsistenteQuickChipsBarProps {
  cargando: boolean;
  modoSucursalUnica?: boolean;
  onEjecutarChip: (
    etiqueta: string,
    tool: string,
    argumentos: Record<string, unknown>,
  ) => Promise<void>;
}

export function AsistenteQuickChipsBar({
  cargando,
  modoSucursalUnica = false,
  onEjecutarChip,
}: AsistenteQuickChipsBarProps) {
  const { tienePermiso } = usePermissions();
  const puedeListarSucursales =
    !modoSucursalUnica && tienePermiso(PERMISSIONS.ADMIN_GESTIONAR_SUCURSALES);

  const [categoriaActiva, setCategoriaActiva] = useState<ChipCategoria>('Ventas');
  const [chipActivo, setChipActivo] = useState<AsistenteChipConfig | null>(null);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  const [sucursalSel, setSucursalSel] = useState('');
  const [sucursalDestinoSel, setSucursalDestinoSel] = useState('');
  const [rangoSel, setRangoSel] = useState<RangoRapidoId>('hoy');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [productoInput, setProductoInput] = useState('');
  const [diasSinMov, setDiasSinMov] = useState('30');

  useEffect(() => {
    if (!puedeListarSucursales) return;
    let cancelado = false;
    sucursalesService
      .listar()
      .then((lista) => {
        if (!cancelado) {
          setSucursales(lista.filter((s) => s.isActive));
        }
      })
      .catch(() => {
        // Silencioso: si falla el selector sigue funcionando como campo de texto
      });
    return () => {
      cancelado = true;
    };
  }, [puedeListarSucursales]);

  const chipsVisibles = CHIPS_ASISTENTE_CATALOGO.filter(
    (c) =>
      c.categoria === categoriaActiva &&
      (!modoSucursalUnica || !c.esGlobal),
  );

  const categoriasDisponibles = CHIPS_CATEGORIAS.filter((cat) =>
    CHIPS_ASISTENTE_CATALOGO.some(
      (c) => c.categoria === cat && (!modoSucursalUnica || !c.esGlobal),
    ),
  );

  const tieneParam = (chip: AsistenteChipConfig, p: NonNullable<AsistenteChipConfig['parametrosRequeridos']>[number]) =>
    Boolean(chip.parametrosRequeridos?.includes(p));

  const seleccionarChip = (chip: AsistenteChipConfig) => {
    if (cargando) return;
    const params = chip.parametrosRequeridos ?? [];
    const paramsEfectivos = modoSucursalUnica
      ? params.filter((p) => p !== 'sucursal_opcional' && p !== 'sucursal_requerida' && p !== 'sucursal_comparar')
      : params;

    if (paramsEfectivos.length === 0) {
      setChipActivo(null);
      void onEjecutarChip(chip.etiqueta, chip.tool, { ...(chip.argumentosBase ?? {}) });
      return;
    }

    setChipActivo(chip);
  };

  const ejecutarChipActivo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chipActivo || cargando) return;

    const args: Record<string, unknown> = { ...(chipActivo.argumentosBase ?? {}) };

    if (
      !modoSucursalUnica &&
      (tieneParam(chipActivo, 'sucursal_opcional') || tieneParam(chipActivo, 'sucursal_requerida')) &&
      sucursalSel.trim()
    ) {
      args.sucursal = sucursalSel.trim();
    }

    if (!modoSucursalUnica && tieneParam(chipActivo, 'sucursal_comparar')) {
      if (sucursalSel.trim()) args.sucursalA = sucursalSel.trim();
      if (sucursalDestinoSel.trim()) args.sucursalB = sucursalDestinoSel.trim();
    }

    if (tieneParam(chipActivo, 'rango')) {
      if (rangoSel === 'personalizado') {
        args.periodo = 'personalizado';
        if (fechaInicio) args.fechaInicio = fechaInicio;
        if (fechaFin) args.fechaFin = fechaFin;
      } else {
        const encontrado = RANGOS_RAPIDOS_ASISTENTE.find((r) => r.id === rangoSel);
        if (encontrado) {
          Object.assign(args, encontrado.payload);
        }
      }
    }

    if (tieneParam(chipActivo, 'producto') && productoInput.trim()) {
      args.producto = productoInput.trim();
    }

    if (tieneParam(chipActivo, 'dias_sin_movimiento')) {
      const diasNum = Number(diasSinMov);
      if (Number.isFinite(diasNum) && diasNum > 0) {
        args.diasSinMovimiento = Math.floor(diasNum);
      }
    }

    await onEjecutarChip(chipActivo.etiqueta, chipActivo.tool, args);
  };

  const puedeEnviarChip = (() => {
    if (!chipActivo || cargando) return false;
    if (tieneParam(chipActivo, 'producto') && !productoInput.trim()) return false;
    if (
      !modoSucursalUnica &&
      tieneParam(chipActivo, 'sucursal_comparar') &&
      (!sucursalSel.trim() || !sucursalDestinoSel.trim())
    ) {
      return false;
    }
    if (
      tieneParam(chipActivo, 'rango') &&
      rangoSel === 'personalizado' &&
      (!fechaInicio || !fechaFin)
    ) {
      return false;
    }
    return true;
  })();

  return (
    <Tarjeta
      titulo={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-brand-500" />
          <span>Consultas rápidas</span>
        </span>
      }
      subtitulo="Ejecuta reportes y métricas directas sin consumir tokens del modelo"
      bodyClassName="p-4 sm:p-5 space-y-3.5"
    >
      {/* Tabs de categoría */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Categorías de consultas rápidas">
        {categoriasDisponibles.map((cat) => {
          const activa = cat === categoriaActiva;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activa}
              onClick={() => {
                setCategoriaActiva(cat);
                setChipActivo(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-sans font-medium transition-colors cursor-pointer ${
                activa
                  ? 'bg-brand-600/18 dark:bg-brand-500/22 border border-brand-500/40 text-brand-700 dark:text-brand-200'
                  : 'superficie-control border border-border text-text-muted hover:text-text'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Chips de la categoría */}
      <div className="flex flex-wrap gap-2">
        {chipsVisibles.map((chip) => {
          const seleccionado = chipActivo?.id === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              disabled={cargando}
              onClick={() => seleccionarChip(chip)}
              className={`px-3 py-1.5 rounded-xl text-xs font-sans transition-all cursor-pointer disabled:opacity-50 ${
                seleccionado
                  ? 'bg-brand-600 text-btn-primario-texto font-medium shadow-sm'
                  : 'superficie-control border border-border text-text hover:border-brand-500/40 font-normal'
              }`}
            >
              {chip.etiqueta}
            </button>
          );
        })}
      </div>

      {/* Panel mínimo de parámetros si el chip seleccionado los requiere */}
      {chipActivo && (
        <form
          onSubmit={(e) => void ejecutarChipActivo(e)}
          className="superficie-control rounded-xl border border-border p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text">
              Configurar: <span className="text-brand-600 dark:text-brand-300">{chipActivo.etiqueta}</span>
            </span>
            <button
              type="button"
              onClick={() => setChipActivo(null)}
              className="p-1 rounded-lg text-text-muted hover:text-text cursor-pointer"
              aria-label="Cerrar parámetros"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {!modoSucursalUnica &&
              (tieneParam(chipActivo, 'sucursal_opcional') ||
                tieneParam(chipActivo, 'sucursal_requerida') ||
                tieneParam(chipActivo, 'sucursal_comparar')) && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-text-muted">
                    {tieneParam(chipActivo, 'sucursal_comparar') ? 'Sucursal A' : 'Sucursal (opcional)'}
                  </label>
                  {sucursales.length > 0 ? (
                    <select
                      value={sucursalSel}
                      onChange={(e) => setSucursalSel(e.target.value)}
                      className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                    >
                      <option value="">
                        {tieneParam(chipActivo, 'sucursal_comparar') ? 'Selecciona sede…' : 'Todas las sucursales'}
                      </option>
                      {sucursales.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={sucursalSel}
                      onChange={(e) => setSucursalSel(e.target.value)}
                      placeholder="Nombre o ID de sede"
                      className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text placeholder:text-text-muted"
                    />
                  )}
                </div>
              )}

            {!modoSucursalUnica && tieneParam(chipActivo, 'sucursal_comparar') && (
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-text-muted">Sucursal B</label>
                {sucursales.length > 0 ? (
                  <select
                    value={sucursalDestinoSel}
                    onChange={(e) => setSucursalDestinoSel(e.target.value)}
                    className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                  >
                    <option value="">Selecciona sede…</option>
                    {sucursales.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={sucursalDestinoSel}
                    onChange={(e) => setSucursalDestinoSel(e.target.value)}
                    placeholder="Segunda sucursal"
                    className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text placeholder:text-text-muted"
                  />
                )}
              </div>
            )}

            {tieneParam(chipActivo, 'producto') && (
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-text-muted">Producto (nombre o SKU)</label>
                <input
                  type="text"
                  value={productoInput}
                  onChange={(e) => setProductoInput(e.target.value)}
                  placeholder="Ej. Taladro o SKU-101"
                  className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text placeholder:text-text-muted"
                />
              </div>
            )}

            {tieneParam(chipActivo, 'dias_sin_movimiento') && (
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-text-muted">Días sin movimiento</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={diasSinMov}
                  onChange={(e) => setDiasSinMov(e.target.value)}
                  className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text tabular-nums"
                />
              </div>
            )}

            {tieneParam(chipActivo, 'rango') && (
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] font-medium text-text-muted">Rango de fechas</label>
                <div className="flex flex-wrap gap-1.5">
                  {RANGOS_RAPIDOS_ASISTENTE.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRangoSel(r.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium tabular-nums cursor-pointer ${
                        rangoSel === r.id
                          ? 'bg-brand-600/20 border border-brand-500/40 text-brand-700 dark:text-brand-200'
                          : 'superficie-control border border-border text-text-muted hover:text-text'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tieneParam(chipActivo, 'rango') && rangoSel === 'personalizado' && (
              <>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-text-muted">Desde</label>
                  <input
                    type="date"
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-text-muted">Hasta</label>
                  <input
                    type="date"
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="w-full rounded-lg superficie-control border border-border px-2.5 py-1.5 text-xs text-text tabular-nums"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end">
            <Button3D type="submit" size="panel-sm" variant="gold" disabled={!puedeEnviarChip}>
              <Play className="w-3.5 h-3.5" />
              <span>Consultar</span>
            </Button3D>
          </div>
        </form>
      )}
    </Tarjeta>
  );
}
