'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Sucursal } from '@/features/administracion';
import { Button3D } from '@/components/ui';
import type { AsistenteChipConfig } from '../data/chips.config';
import type { ExtrasEjecucionChip } from '../hooks/useAsistenteFiltros';

interface AsistenteChipPopoverProps {
  chip: AsistenteChipConfig | null;
  sucursales: Sucursal[];
  sucursalPreseleccionada: string;
  cargando: boolean;
  onCerrar: () => void;
  onConfirmar: (chip: AsistenteChipConfig, extras: ExtrasEjecucionChip) => Promise<void>;
}

export function AsistenteChipPopover({
  chip,
  sucursales,
  sucursalPreseleccionada,
  cargando,
  onCerrar,
  onConfirmar,
}: AsistenteChipPopoverProps) {
  const [producto, setProducto] = useState('');
  const [diasSinMovimiento, setDiasSinMovimiento] = useState('30');
  const [sucursalA, setSucursalA] = useState(sucursalPreseleccionada);
  const [sucursalB, setSucursalB] = useState('');

  useEffect(() => {
    if (!chip) return;
    setProducto('');
    setDiasSinMovimiento('30');
    setSucursalA(sucursalPreseleccionada);
    setSucursalB('');
  }, [chip, sucursalPreseleccionada]);

  useEffect(() => {
    if (!chip) return;
    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', manejarEscape);
    return () => document.removeEventListener('keydown', manejarEscape);
  }, [chip, onCerrar]);

  if (!chip) return null;

  const params = chip.parametrosRequeridos ?? [];
  const pideProducto = params.includes('producto');
  const pideDias = params.includes('dias_sin_movimiento');
  const pideComparar = params.includes('sucursal_comparar');

  const esValido = (() => {
    if (pideProducto && !producto.trim()) return false;
    if (pideDias) {
      const n = Number(diasSinMovimiento);
      if (!Number.isFinite(n) || n <= 0) return false;
    }
    if (pideComparar && (!sucursalA.trim() || !sucursalB.trim() || sucursalA.trim() === sucursalB.trim())) {
      return false;
    }
    return true;
  })();

  const manejarSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!esValido || cargando) return;
    await onConfirmar(chip, {
      ...(pideProducto ? { producto: producto.trim() } : {}),
      ...(pideDias ? { diasSinMovimiento: Math.floor(Number(diasSinMovimiento)) } : {}),
      ...(pideComparar ? { sucursalA: sucursalA.trim(), sucursalB: sucursalB.trim() } : {}),
    });
  };

  return (
    <form
      onSubmit={(e) => void manejarSubmit(e)}
      role="dialog"
      aria-label={`Parámetros para ${chip.etiqueta}`}
      className="vidrio-popover p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text truncate">{chip.etiqueta}</span>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="text-text-muted hover:text-text p-1 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {pideProducto && (
        <div className="space-y-1">
          <label
            htmlFor="chip-popover-producto"
            className="block text-[11px] font-medium text-text-muted"
          >
            Nombre o SKU del producto
          </label>
          <input
            id="chip-popover-producto"
            type="text"
            autoFocus
            value={producto}
            onChange={(e) => setProducto(e.target.value)}
            placeholder="Ej. Cemento gris o SKU-102"
            className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          />
        </div>
      )}

      {pideDias && (
        <div className="space-y-1">
          <label
            htmlFor="chip-popover-dias"
            className="block text-[11px] font-medium text-text-muted"
          >
            Días sin movimiento
          </label>
          <input
            id="chip-popover-dias"
            type="number"
            min={1}
            max={366}
            autoFocus
            value={diasSinMovimiento}
            onChange={(e) => setDiasSinMovimiento(e.target.value)}
            className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          />
        </div>
      )}

      {pideComparar && (
        <div className="space-y-2.5">
          {!sucursalPreseleccionada && (
            <div className="space-y-1">
              <label
                htmlFor="chip-popover-suc-a"
                className="block text-[11px] font-medium text-text-muted"
              >
                Primera sucursal
              </label>
              {sucursales.length > 0 ? (
                <select
                  id="chip-popover-suc-a"
                  value={sucursalA}
                  onChange={(e) => setSucursalA(e.target.value)}
                  className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                >
                  <option value="">Selecciona una sede</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="chip-popover-suc-a"
                  type="text"
                  value={sucursalA}
                  onChange={(e) => setSucursalA(e.target.value)}
                  placeholder="Ej. Principal"
                  className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                />
              )}
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="chip-popover-suc-b"
              className="block text-[11px] font-medium text-text-muted"
            >
              Segunda sucursal
            </label>
            {sucursales.length > 0 ? (
              <select
                id="chip-popover-suc-b"
                value={sucursalB}
                onChange={(e) => setSucursalB(e.target.value)}
                className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
              >
                <option value="">Selecciona la segunda sede</option>
                {sucursales
                  .filter((s) => String(s.id) !== sucursalA)
                  .map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.nombre}
                    </option>
                  ))}
              </select>
            ) : (
              <input
                id="chip-popover-suc-b"
                type="text"
                value={sucursalB}
                onChange={(e) => setSucursalB(e.target.value)}
                placeholder="Ej. Norte"
                className="w-full rounded-xl superficie-control px-3 py-2 text-xs text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
              />
            )}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCerrar}
          className="superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text-muted hover:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
        >
          Cancelar
        </button>
        <Button3D
          type="submit"
          size="panel-sm"
          disabled={!esValido || cargando}
        >
          Consultar
        </Button3D>
      </div>
    </form>
  );
}
