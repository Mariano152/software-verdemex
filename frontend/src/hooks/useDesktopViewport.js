import { useEffect } from 'react';

/**
 * En pantallas pequeñas presenta una ruta como lienzo de escritorio completo.
 * El navegador lo ajusta al ancho del teléfono y conserva el zoom nativo por pellizco.
 */
export default function useDesktopViewport(width = 1280) {
  useEffect(() => {
    const viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) return undefined;

    const isPhone = window.screen.width <= 820 || window.innerWidth <= 820;
    if (!isPhone) return undefined;

    const previous = viewport.getAttribute('content');
    viewport.setAttribute('content', `width=${width}, minimum-scale=0.1, maximum-scale=5, user-scalable=yes`);

    return () => viewport.setAttribute('content', previous || 'width=device-width, initial-scale=1');
  }, [width]);
}
