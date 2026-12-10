import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LuScan, LuZoomIn, LuZoomOut } from 'react-icons/lu';
import './ChartFrame.css';

/*
 * ChartFrame: en pantallas < 1024px muestra la gráfica COMPLETA con su diseño de escritorio, escalada al ancho de
 * la tarjeta, y permite acercarla en la misma tarjeta (botones, pellizco o doble toque) y recorrerla arrastrando.
 * En escritorio (>= 1024px) los envoltorios usan display:contents: la gráfica se ve exactamente igual que sin él,
 * y como el árbol DOM no cambia, cruzar los 1024px (tableta al girar) no desmonta la gráfica.
 */

const DESKTOP_QUERY = '(min-width: 1024px)';
const MAX_ZOOM = 2.5;
const STEP = 1.5;
const DOUBLE_TAP_FACTOR = 2.5;
const DOUBLE_TAP_MS = 300;
const WINDOW_RATIO = 0.62;

const subscribeDesktop = (callback) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
};
const getIsDesktop = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(DESKTOP_QUERY).matches);

// Alto de la ventana visible: se actualiza al cambiar el tamaño o la orientación.
const subscribeViewport = (callback) => {
  window.addEventListener('resize', callback);
  window.addEventListener('orientationchange', callback);
  return () => {
    window.removeEventListener('resize', callback);
    window.removeEventListener('orientationchange', callback);
  };
};
const getViewportHeight = () => (typeof window === 'undefined' ? 800 : window.innerHeight);

/** Tamaño sin transformaciones de un elemento, actualizado con ResizeObserver. */
function useElementSize(ref) {
  const [size, setSize] = useState({ width: 0, outerWidth: 0, outerHeight: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const update = () => setSize((prev) => {
      const next = { width: element.clientWidth, outerWidth: element.offsetWidth, outerHeight: element.offsetHeight };
      return prev.width === next.width && prev.outerWidth === next.outerWidth && prev.outerHeight === next.outerHeight ? prev : next;
    });
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * @param {string} title Nombre de la gráfica, usado en las etiquetas accesibles de los controles.
 * @param {number} [designWidth=720] Ancho de escritorio con el que se dibuja la gráfica en móvil.
 * @param {boolean} [fitContent] Usa el ancho natural del contenido si es mayor (tablas).
 */
export default function ChartFrame({ title, designWidth = 720, fitContent = false, children }) {
  const isDesktop = useSyncExternalStore(subscribeDesktop, getIsDesktop, () => false);
  const viewportHeight = useSyncExternalStore(subscribeViewport, getViewportHeight, () => 800);
  const frameRef = useRef(null);
  const containerRef = useRef(null);
  const sizerRef = useRef(null);
  const stageRef = useRef(null);
  const plusRef = useRef(null);
  const container = useElementSize(containerRef);
  const stage = useElementSize(stageRef);

  const contentWidth = stage.outerWidth || designWidth;
  const contentHeight = stage.outerHeight;
  const fit = container.width ? Math.min(1, container.width / contentWidth) : 1;

  // zoom null = vista completa (sigue al ancho disponible aunque cambie).
  const [zoomValue, setZoomValue] = useState(null);
  const zoom = zoomValue ?? fit;
  const zoomed = zoomValue !== null && !isDesktop;
  const [announcement, setAnnouncement] = useState('');
  const [view, setView] = useState({ left: 0, ratio: 1, atStart: true, atEnd: true });

  const applyZoom = useCallback((value) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(fit, value));
    setZoomValue(clamped - fit < 0.01 ? null : clamped);
    return clamped;
  }, [fit]);

  // Punto que debe quedar fijo al cambiar el zoom (coordenadas dentro del contenedor). null = centro.
  const anchorRef = useRef(null);
  const previous = useRef({ zoom, zoomed: false, offsetLeft: 0, offsetTop: 0 });

  const updateView = useCallback(() => {
    const element = containerRef.current;
    if (!element) return;
    const { scrollLeft, scrollWidth, clientWidth } = element;
    const next = {
      left: scrollWidth ? scrollLeft / scrollWidth : 0,
      ratio: scrollWidth ? Math.min(1, clientWidth / scrollWidth) : 1,
      atStart: scrollLeft <= 1,
      atEnd: scrollLeft + clientWidth >= scrollWidth - 1
    };
    setView((prev) => (Object.keys(next).every((key) => Math.abs(prev[key] - next[key]) < 0.001) ? prev : next));
  }, []);

  // Conserva el punto de anclaje. Incluye el desplazamiento del lienzo dentro del contenedor (offsetLeft/Top),
  // para que el primer acercamiento no "salte".
  useLayoutEffect(() => {
    const element = containerRef.current;
    const sizer = sizerRef.current;
    const prev = previous.current;
    const offsetLeft = sizer?.offsetLeft || 0;
    const offsetTop = sizer?.offsetTop || 0;
    previous.current = { zoom, zoomed, offsetLeft, offsetTop };
    if (!element || prev.zoom === zoom) return;
    const anchor = anchorRef.current || { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    anchorRef.current = null;
    if (!zoomed) {
      // Vista completa: no hay desplazamiento interno.
      element.scrollLeft = 0;
      element.scrollTop = 0;
      return;
    }
    // En la vista completa el lienzo no es desplazable: su desplazamiento previo cuenta como 0.
    const startLeft = prev.zoomed ? element.scrollLeft : 0;
    const startTop = prev.zoomed ? element.scrollTop : 0;
    const contentX = (startLeft + anchor.x - prev.offsetLeft) / prev.zoom;
    const contentY = (startTop + anchor.y - prev.offsetTop) / prev.zoom;
    element.scrollLeft = contentX * zoom + offsetLeft - anchor.x;
    element.scrollTop = contentY * zoom + offsetTop - anchor.y;
    updateView();
  }, [zoom, zoomed, updateView]);

  // Gestos: pellizco anclado a los dedos, doble toque / doble clic, Ctrl + rueda (trackpad) y arrastre con ratón.
  const stateRef = useRef({ zoom, fit, zoomed, applyZoom });
  useEffect(() => { stateRef.current = { zoom, fit, zoomed, applyZoom }; });

  useEffect(() => {
    const element = containerRef.current;
    if (!element || isDesktop) return undefined;
    const local = (clientX, clientY) => {
      const rect = element.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };
    const toggleAt = (clientX, clientY) => {
      const { zoomed: isZoomed, fit: currentFit, applyZoom: apply } = stateRef.current;
      anchorRef.current = local(clientX, clientY);
      if (isZoomed) apply(currentFit);
      else apply(currentFit * DOUBLE_TAP_FACTOR);
    };

    let pinch = null;
    let tap = null;
    let lastTap = null;
    let lastTouchToggle = 0;
    const distance = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const onTouchStart = (event) => {
      if (event.touches.length === 2) {
        pinch = { distance: distance(event.touches), zoom: stateRef.current.zoom };
        tap = null;
        lastTap = null;
      } else if (event.touches.length === 1) {
        const touch = event.touches[0];
        tap = { x: touch.clientX, y: touch.clientY, time: Date.now() };
      }
    };
    const onTouchMove = (event) => {
      if (tap && event.touches.length === 1) {
        const touch = event.touches[0];
        if (Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 10) tap = null;
      }
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const [a, b] = event.touches;
      anchorRef.current = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      stateRef.current.applyZoom(pinch.zoom * (distance(event.touches) / pinch.distance));
    };
    const onTouchEnd = (event) => {
      if (event.touches.length < 2) pinch = null;
      if (!tap || event.touches.length > 0) return;
      const now = Date.now();
      if (lastTap && now - lastTap.time < DOUBLE_TAP_MS && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 30) {
        event.preventDefault();
        toggleAt(tap.x, tap.y);
        lastTouchToggle = now;
        lastTap = null;
      } else {
        lastTap = { x: tap.x, y: tap.y, time: now };
      }
      tap = null;
    };
    const onDoubleClick = (event) => {
      if (Date.now() - lastTouchToggle < 600) return;
      event.preventDefault();
      toggleAt(event.clientX, event.clientY);
    };
    const onWheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      anchorRef.current = local(event.clientX, event.clientY);
      stateRef.current.applyZoom(stateRef.current.zoom * Math.exp(-event.deltaY / 300));
    };
    let drag = null;
    const onPointerDown = (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || !stateRef.current.zoomed) return;
      drag = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
      element.classList.add('is-dragging');
    };
    const onPointerMove = (event) => {
      if (!drag) return;
      element.scrollLeft = drag.left - (event.clientX - drag.x);
      element.scrollTop = drag.top - (event.clientY - drag.y);
    };
    const onPointerUp = () => {
      drag = null;
      element.classList.remove('is-dragging');
    };

    element.addEventListener('touchstart', onTouchStart, { passive: true });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    element.addEventListener('touchend', onTouchEnd, { passive: false });
    element.addEventListener('touchcancel', onTouchEnd);
    element.addEventListener('dblclick', onDoubleClick);
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchmove', onTouchMove);
      element.removeEventListener('touchend', onTouchEnd);
      element.removeEventListener('touchcancel', onTouchEnd);
      element.removeEventListener('dblclick', onDoubleClick);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [isDesktop]);

  // Si un control con foco desaparece (vuelta a la vista completa o paso a escritorio), el foco no se pierde.
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (!zoomed) plusRef.current?.focus();
  }, [zoomed]);
  // Recuerda si el foco está en los controles. Quitar un elemento del DOM no dispara focusin, así que el valor
  // sigue siendo válido cuando, al pasar a escritorio, React ya quitó los controles.
  const controlsFocused = useRef(false);
  useEffect(() => {
    const track = (event) => {
      const controls = frameRef.current?.querySelector('.chart-frame__controls');
      controlsFocused.current = Boolean(controls?.contains(event.target));
    };
    document.addEventListener('focusin', track);
    return () => document.removeEventListener('focusin', track);
  }, []);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!isDesktop || !frame || !controlsFocused.current) return;
    controlsFocused.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) {
      const heading = frame.closest('section, article')?.querySelector('h2, h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  }, [isDesktop]);

  const pressZoom = (target) => {
    const result = applyZoom(target);
    const atFit = result - fit < 0.01;
    if (atFit) restoreFocus.current = true;
    setAnnouncement(atFit ? `Vista completa de ${title}` : `Zoom ${Math.round(result * 100)} %`);
  };

  const fitHeight = contentHeight * fit;
  const maxWindow = Math.max(fitHeight, Math.round(viewportHeight * WINDOW_RATIO));
  const height = zoomed ? Math.min(contentHeight * zoom, maxWindow) : fitHeight;

  // Escritorio: envoltorios transparentes (display:contents), sin estilos ni controles.
  if (isDesktop) {
    return (
      <div ref={frameRef} className='chart-frame-pass'>
        <div className='chart-frame-pass'>
          <div ref={containerRef} className='chart-frame-pass'>
            <div ref={sizerRef} className='chart-frame-pass'>
              <div ref={stageRef} className='chart-frame-pass'>{children}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const stageStyle = {
    transform: `scale(${zoom})`,
    ...(fitContent ? { width: 'max-content', minWidth: designWidth } : { width: designWidth })
  };
  const regionProps = zoomed
    ? { tabIndex: 0, role: 'region', 'aria-label': `${title}, vista ampliada. Usa las flechas para desplazarte.` }
    : {};

  return (
    <div ref={frameRef} className={`chart-frame${zoomed ? ' is-zoomed' : ''}`}>
      <div className={`chart-frame__viewport${zoomed && !view.atStart ? ' fade-start' : ''}${zoomed && !view.atEnd ? ' fade-end' : ''}`}>
        <div
          ref={containerRef}
          className='chart-canvas'
          style={{ height: height || undefined }}
          onScroll={zoomed ? updateView : undefined}
          {...regionProps}
        >
          <div ref={sizerRef} className='chart-canvas__sizer' style={{ width: contentWidth * zoom, height: contentHeight * zoom || undefined }}>
            <div ref={stageRef} className='chart-frame-stage' style={stageStyle}>{children}</div>
          </div>
        </div>
      </div>
      {zoomed && view.ratio < 0.999 && (
        <div className='chart-position' aria-hidden='true'>
          <i style={{ left: `${view.left * 100}%`, width: `${view.ratio * 100}%` }} />
        </div>
      )}
      <div className='chart-frame__controls'>
        {!zoomed && <p className='chart-frame__hint'>Pellizca o toca dos veces para acercar</p>}
        <div className='chart-zoom' role='group' aria-label={`Zoom de la gráfica ${title}`}>
          {zoomed && (
            <button type='button' className='chart-frame__icon' aria-label={`Alejar gráfica ${title}`} onClick={() => pressZoom(zoom / STEP)}>
              <LuZoomOut aria-hidden='true' />
            </button>
          )}
          <button
            ref={plusRef}
            type='button'
            className='chart-frame__icon'
            aria-label={`Acercar gráfica ${title}`}
            disabled={zoom >= MAX_ZOOM - 0.005}
            onClick={() => pressZoom(zoom * STEP)}
          >
            <LuZoomIn aria-hidden='true' />
          </button>
          {zoomed && (
            <button type='button' className='chart-frame__chip' aria-label={`Ajustar gráfica ${title} a la vista completa`} onClick={() => pressZoom(fit)}>
              <LuScan aria-hidden='true' />Ajustar
            </button>
          )}
        </div>
        <span className='sr-only' aria-live='polite'>{announcement}</span>
      </div>
    </div>
  );
}
