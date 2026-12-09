'use client';

/**
 * useConfiguracionFiscalB2B — Perfil fiscal del emisor y parámetros vigentes (UVT, IBC)
 * que expone el backend en GET /ventas/parametros-fiscales.
 *
 * Se pide una sola vez por sesión de página (caché en memoria) y alimenta:
 * - la vista previa de impuestos (misma función que usa el backend), y
 * - el panel de demo (solo se habilita si el simulador está encendido en el backend).
 */
import { useEffect, useState } from 'react';
import type { ConfiguracionFiscalPublicaDto } from '@inventa/contracts';
import { vendedorB2bService } from '../api';

let cache: ConfiguracionFiscalPublicaDto | null = null;
let enCurso: Promise<ConfiguracionFiscalPublicaDto | null> | null = null;

function cargar(): Promise<ConfiguracionFiscalPublicaDto | null> {
  if (cache) return Promise.resolve(cache);
  if (!enCurso) {
    enCurso = vendedorB2bService
      .obtenerParametrosFiscales()
      .then((cfg) => {
        cache = cfg;
        return cfg;
      })
      .catch(() => null)
      .finally(() => {
        enCurso = null;
      });
  }
  return enCurso;
}

export function useConfiguracionFiscalB2B(): ConfiguracionFiscalPublicaDto | null {
  const [config, setConfig] = useState<ConfiguracionFiscalPublicaDto | null>(cache);

  useEffect(() => {
    if (cache) return;
    let activo = true;
    void cargar().then((cfg) => {
      if (activo) setConfig(cfg);
    });
    return () => {
      activo = false;
    };
  }, []);

  return config;
}
