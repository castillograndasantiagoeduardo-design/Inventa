'use client';

/**
 * useCajonAccesible — Comportamiento accesible para cajones y diálogos superpuestos.
 *
 * Mientras `abierto` es true:
 * 1. Mueve el foco al primer elemento enfocable del contenedor (o al propio contenedor).
 * 2. Atrapa el foco con Tab / Shift+Tab dentro del contenedor.
 * 3. Cierra con la tecla Escape.
 * 4. Bloquea el scroll del <body> detrás de la superposición.
 * 5. Opcional: cierra automáticamente cuando la media query `cerrarSiCoincide` pasa a
 *    cumplirse (ej. el cajón móvil se cierra al ensanchar la ventana a escritorio).
 * Al cerrarse devuelve el foco al elemento que lo tenía antes de abrir.
 */

import { useEffect, useRef } from 'react';

const SELECTOR_ENFOCABLES = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

interface OpcionesCajon {
  /** Media query que, al cumplirse, cierra el cajón (ej. `(min-width: 768px)`). */
  cerrarSiCoincide?: string;
}

export function useCajonAccesible<T extends HTMLElement = HTMLDivElement>(
  abierto: boolean,
  onCerrar: () => void,
  { cerrarSiCoincide }: OpcionesCajon = {},
) {
  const ref = useRef<T>(null);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  });

  useEffect(() => {
    if (!abierto) return;

    const nodo = ref.current;
    const focoPrevio = document.activeElement as HTMLElement | null;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const enfocables = (): HTMLElement[] =>
      nodo
        ? Array.from(nodo.querySelectorAll<HTMLElement>(SELECTOR_ENFOCABLES)).filter(
            (el) => el.getClientRects().length > 0,
          )
        : [];

    (enfocables()[0] ?? nodo)?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCerrarRef.current();
        return;
      }
      if (e.key !== 'Tab' || !nodo) return;
      const lista = enfocables();
      if (lista.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === primero || !nodo.contains(activo))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (activo === ultimo || !nodo.contains(activo))) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    const mq = cerrarSiCoincide ? window.matchMedia(cerrarSiCoincide) : null;
    const onCambioMedia = () => {
      if (mq?.matches) onCerrarRef.current();
    };
    mq?.addEventListener('change', onCambioMedia);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      mq?.removeEventListener('change', onCambioMedia);
      document.body.style.overflow = overflowPrevio;
      if (focoPrevio && document.contains(focoPrevio)) {
        focoPrevio.focus({ preventScroll: true });
      }
    };
  }, [abierto, cerrarSiCoincide]);

  return ref;
}
