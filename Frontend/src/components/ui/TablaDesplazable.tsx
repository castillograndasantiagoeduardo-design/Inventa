'use client';

/**
 * TablaDesplazable — Contenedor de scroll horizontal controlado para tablas analíticas densas
 * (Kardex, reportes, auditoría…) en pantallas angostas.
 *
 * - El desborde queda confinado a la tabla: la página nunca gana scroll horizontal.
 * - Degradados en los bordes indican que hay más columnas a izquierda/derecha.
 * - Cuando hay desborde, la región es enfocable (`tabIndex=0`) para recorrerla con las
 *   flechas del teclado y se anuncia con `role="region"` + `aria-label`.
 */

import React, { useEffect, useRef, useState } from 'react';

interface TablaDesplazableProps {
  /** Nombre accesible de la región desplazable (ej. "Tabla de movimientos de Kardex"). */
  etiqueta: string;
  children: React.ReactNode;
  className?: string;
}

export function TablaDesplazable({ etiqueta, children, className = '' }: TablaDesplazableProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [bordes, setBordes] = useState({ izquierda: false, derecha: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const actualizar = () => {
      const izquierda = el.scrollLeft > 1;
      const derecha = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setBordes((prev) =>
        prev.izquierda === izquierda && prev.derecha === derecha ? prev : { izquierda, derecha },
      );
    };
    actualizar();
    el.addEventListener('scroll', actualizar, { passive: true });
    const observador = new ResizeObserver(actualizar);
    observador.observe(el);
    if (el.firstElementChild) observador.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', actualizar);
      observador.disconnect();
    };
  }, []);

  const desborda = bordes.izquierda || bordes.derecha;

  return (
    <div className={`relative min-w-0 ${className}`}>
      <div
        ref={ref}
        role="region"
        aria-label={etiqueta}
        tabIndex={desborda ? 0 : undefined}
        className="overflow-x-auto overscroll-x-contain custom-scrollbar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/60"
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg/80 to-transparent transition-opacity duration-200 ${
          bordes.izquierda ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-bg/80 to-transparent transition-opacity duration-200 ${
          bordes.derecha ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
