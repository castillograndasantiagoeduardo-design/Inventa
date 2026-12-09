'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PERMISSIONS } from '@inventa/contracts';
import { sucursalesService, type Sucursal } from '@/features/administracion';
import { usePermissions } from '@/features/autenticacion';
import { aFechaISO, formatRangoCorto } from '@/lib/format/fecha';
import {
  RANGOS_RAPIDOS_ASISTENTE,
  type AsistenteChipConfig,
  type RangoRapidoId,
} from '../data/chips.config';

export interface ExtrasEjecucionChip {
  producto?: string;
  sucursalA?: string;
  sucursalB?: string;
  diasSinMovimiento?: number;
}

export interface UseAsistenteFiltrosOptions {
  modoSucursalUnica?: boolean;
}

export interface UseAsistenteFiltrosResult {
  sucursales: Sucursal[];
  cargandoSucursales: boolean;
  puedeFiltrarSucursal: boolean;
  sucursalId: string;
  setSucursalId: (id: string) => void;
  nombreSucursalSeleccionada: string;
  rangoId: RangoRapidoId;
  setRangoId: (id: RangoRapidoId) => void;
  fechaInicio: string;
  setFechaInicio: (fecha: string) => void;
  fechaFin: string;
  setFechaFin: (fecha: string) => void;
  rangoPersonalizadoValido: boolean;
  etiquetaRangoCorto: string;
  construirArgumentosChip: (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => Record<string, unknown>;
  construirEtiquetaMensajeChip: (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => string;
}

const ETIQUETA_RANGO_CORTA: Record<RangoRapidoId, string> = {
  hoy: 'Hoy',
  ayer: 'Ayer',
  '7d': '7D',
  '15d': '15D',
  '30d': '30D',
  personalizado: 'Personalizado',
};

/**
 * Única fuente de verdad para los filtros globales del panel derecho de consultas rápidas
 * (sucursal y rango temporal). Reutiliza `sucursalesService` y `aFechaISO`.
 */
export function useAsistenteFiltros({
  modoSucursalUnica = false,
}: UseAsistenteFiltrosOptions = {}): UseAsistenteFiltrosResult {
  const { tienePermiso } = usePermissions();
  const puedeFiltrarSucursal =
    !modoSucursalUnica && tienePermiso(PERMISSIONS.ADMIN_GESTIONAR_SUCURSALES);

  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [cargandoSucursales, setCargandoSucursales] = useState(false);

  const hoyIso = useMemo(() => aFechaISO(), []);
  const [sucursalId, setSucursalId] = useState('');
  const [rangoId, setRangoId] = useState<RangoRapidoId>('7d');
  const [fechaInicio, setFechaInicio] = useState(hoyIso);
  const [fechaFin, setFechaFin] = useState(hoyIso);

  useEffect(() => {
    if (!puedeFiltrarSucursal) {
      setSucursales([]);
      return;
    }

    let cancelado = false;
    setCargandoSucursales(true);

    sucursalesService
      .listar()
      .then((lista) => {
        if (!cancelado) {
          setSucursales(lista.filter((s) => s.isActive));
        }
      })
      .catch(() => {
        // Si falla la carga, el selector permanece en "Todas las sedes"
      })
      .finally(() => {
        if (!cancelado) {
          setCargandoSucursales(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [puedeFiltrarSucursal]);

  const nombreSucursalSeleccionada = useMemo(() => {
    if (!sucursalId) return 'Todas las sedes';
    const encontrada = sucursales.find((s) => String(s.id) === sucursalId);
    return encontrada ? encontrada.nombre : sucursalId;
  }, [sucursalId, sucursales]);

  const rangoPersonalizadoValido = Boolean(
    fechaInicio && fechaFin && fechaInicio <= fechaFin,
  );

  const etiquetaRangoCorto = useMemo(() => {
    if (rangoId === 'personalizado') {
      return formatRangoCorto(fechaInicio, fechaFin) || 'Personalizado';
    }
    return ETIQUETA_RANGO_CORTA[rangoId];
  }, [rangoId, fechaInicio, fechaFin]);

  const construirArgumentosChip = useCallback(
    (
      chip: AsistenteChipConfig,
      extras?: ExtrasEjecucionChip,
    ): Record<string, unknown> => {
      const args: Record<string, unknown> = { ...(chip.argumentosBase ?? {}) };
      const params = chip.parametrosRequeridos ?? [];

      const usaSucursalSimple =
        params.includes('sucursal_opcional') || params.includes('sucursal_requerida');
      if (!modoSucursalUnica && usaSucursalSimple && sucursalId.trim()) {
        const idNum = Number(sucursalId);
        args.sucursal = Number.isInteger(idNum) && idNum > 0 ? idNum : sucursalId.trim();
      }

      if (!modoSucursalUnica && params.includes('sucursal_comparar')) {
        const origen = (extras?.sucursalA ?? sucursalId).trim();
        const destino = (extras?.sucursalB ?? '').trim();
        if (origen) {
          const idA = Number(origen);
          args.sucursalA = Number.isInteger(idA) && idA > 0 ? idA : origen;
        }
        if (destino) {
          const idB = Number(destino);
          args.sucursalB = Number.isInteger(idB) && idB > 0 ? idB : destino;
        }
      }

      if (params.includes('rango')) {
        if (rangoId === 'personalizado') {
          args.periodo = 'personalizado';
          if (fechaInicio) args.fechaInicio = fechaInicio;
          if (fechaFin) args.fechaFin = fechaFin;
        } else {
          const rangoConfig = RANGOS_RAPIDOS_ASISTENTE.find((r) => r.id === rangoId);
          if (rangoConfig) {
            Object.assign(args, rangoConfig.payload);
          }
        }
      }

      if (params.includes('producto') && extras?.producto?.trim()) {
        args.producto = extras.producto.trim();
      }

      if (params.includes('dias_sin_movimiento')) {
        const dias = Number(extras?.diasSinMovimiento ?? 30);
        if (Number.isFinite(dias) && dias > 0) {
          args.diasSinMovimiento = Math.floor(dias);
        }
      }

      return args;
    },
    [modoSucursalUnica, sucursalId, rangoId, fechaInicio, fechaFin],
  );

  const construirEtiquetaMensajeChip = useCallback(
    (chip: AsistenteChipConfig, extras?: ExtrasEjecucionChip): string => {
      const partes = [chip.etiqueta];
      const params = chip.parametrosRequeridos ?? [];

      if (extras?.producto?.trim()) {
        partes.push(extras.producto.trim());
      }

      if (
        !modoSucursalUnica &&
        (params.includes('sucursal_opcional') || params.includes('sucursal_requerida')) &&
        sucursalId.trim()
      ) {
        partes.push(nombreSucursalSeleccionada);
      }

      if (params.includes('rango')) {
        partes.push(etiquetaRangoCorto);
      }

      return partes.join(' · ');
    },
    [modoSucursalUnica, sucursalId, nombreSucursalSeleccionada, etiquetaRangoCorto],
  );

  return {
    sucursales,
    cargandoSucursales,
    puedeFiltrarSucursal,
    sucursalId,
    setSucursalId,
    nombreSucursalSeleccionada,
    rangoId,
    setRangoId,
    fechaInicio,
    setFechaInicio,
    fechaFin,
    setFechaFin,
    rangoPersonalizadoValido,
    etiquetaRangoCorto,
    construirArgumentosChip,
    construirEtiquetaMensajeChip,
  };
}
