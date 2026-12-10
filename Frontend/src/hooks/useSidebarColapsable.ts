'use client';

/**
 * useSidebarColapsable — Estado de colapso (dock `w-20`) de las barras laterales del panel.
 *
 * En tablet (768px–1023px) la barra arranca colapsada para no robarle 256px al contenido;
 * en escritorio (≥ 1024px) arranca expandida. Al cruzar el breakpoint se resincroniza.
 * El usuario puede seguir colapsando/expandiendo manualmente con `setColapsado`.
 */

import { useEffect, useState } from 'react';

const MEDIA_TABLET = '(min-width: 768px) and (max-width: 1023.98px)';

export function useSidebarColapsable() {
  const [colapsado, setColapsado] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(MEDIA_TABLET);
    const sincronizar = () => setColapsado(mq.matches);
    sincronizar();
    mq.addEventListener('change', sincronizar);
    return () => mq.removeEventListener('change', sincronizar);
  }, []);

  return [colapsado, setColapsado] as const;
}
