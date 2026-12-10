'use client';

/**
 * LandingMenuMovil.tsx — Menú desplegable de la landing para pantallas < md.
 *
 * Botón hamburguesa + panel .vidrio-popover con los enlaces de sección y las acciones de cuenta
 * que no caben en la barra. Foco atrapado, Esc para cerrar, se cierra al elegir un enlace o al
 * ensanchar la ventana a md. El panel va en un portal: el backdrop-filter de la barra
 * convertiría a la barra en el bloque contenedor de los elementos fixed.
 */

import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Menu, X } from 'lucide-react';
import { useCajonAccesible } from '@/hooks/useCajonAccesible';
import { BotonLanding } from './BotonLanding';

interface LandingMenuMovilProps {
  enlaces: { href: string; etiqueta: string; activo: boolean }[];
  acciones: { href: string; etiqueta: string; principal?: boolean }[];
}

export function LandingMenuMovil({ enlaces, acciones }: LandingMenuMovilProps) {
  const [abierto, setAbierto] = useState(false);
  const panelId = useId();
  const cerrar = () => setAbierto(false);
  const ref = useCajonAccesible<HTMLDivElement>(abierto, cerrar, { cerrarSiCoincide: '(min-width: 768px)' });

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-expanded={abierto}
        aria-controls={panelId}
        aria-label="Abrir menú"
        className="superficie-control grid size-11 place-items-center rounded-xl text-text-muted hover:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      {abierto &&
        createPortal(
        <div className="fixed inset-0 z-50 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" aria-hidden="true" onClick={cerrar} />
          <div
            ref={ref}
            id={panelId}
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            tabIndex={-1}
            className="vidrio-popover relative rounded-2xl p-3 outline-none max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={cerrar}
                aria-label="Cerrar menú"
                className="grid size-11 place-items-center rounded-xl text-text-muted hover:text-text hover:bg-slate-900/5 dark:hover:bg-white/8 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="space-y-1">
              {enlaces.map((e) => (
                <li key={e.href}>
                  <a
                    href={e.href}
                    onClick={cerrar}
                    aria-current={e.activo ? 'true' : undefined}
                    className={`flex min-h-11 items-center rounded-xl px-4 font-sans text-base font-medium transition-colors ${
                      e.activo ? 'superficie-control text-text' : 'text-text-muted hover:text-text'
                    }`}
                  >
                    {e.etiqueta}
                  </a>
                </li>
              ))}
            </ul>
            {acciones.length > 0 && (
              <div className="mt-3 grid gap-2 border-t border-border pt-3" onClick={cerrar}>
                {acciones.map((a) => (
                  <BotonLanding
                    key={a.href}
                    href={a.href}
                    variante={a.principal ? 'primario' : 'secundario'}
                    className="w-full min-h-11"
                  >
                    {a.etiqueta}
                  </BotonLanding>
                ))}
              </div>
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
