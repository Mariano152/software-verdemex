import { useEffect, useRef } from 'react';

// Elementos que pueden recibir foco con Tab dentro de un diálogo.
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

// Pila de diálogos abiertos: solo el superior responde a Esc, Tab y clic en el fondo
// (p. ej. un ConfirmDialog abierto encima de un modal de registro).
const openDialogs = [];

// Contador global del bloqueo de scroll: el overflow original del body se guarda al abrir
// el primer diálogo (0 → 1) y se restaura solo cuando se cierra el último (→ 0), aunque
// los diálogos se cierren en otro orden.
let scrollLockCount = 0;
let originalBodyOverflow = '';

function acquireScrollLock() {
  if (scrollLockCount === 0) {
    originalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
}

function releaseScrollLock() {
  if (scrollLockCount === 0) return;
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    document.body.style.overflow = originalBodyOverflow;
  }
}

const isVisible = (element) => element.getClientRects().length > 0;

export function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) => isVisible(element) && !element.closest('[inert]')
  );
}

/**
 * Mantiene el foco dentro de `container` al pulsar Tab / Shift+Tab.
 * Devuelve true si gestionó el evento.
 */
export function trapTabKey(event, container) {
  if (event.key !== 'Tab' || !container) return false;
  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    event.preventDefault();
    container.focus?.({ preventScroll: true });
    return true;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !container.contains(active))) {
    event.preventDefault();
    last.focus();
    return true;
  }
  if (!event.shiftKey && (active === last || !container.contains(active))) {
    event.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

/**
 * Accesibilidad de diálogos modales (WCAG 2.2): foco inicial, trampa de foco, Esc para cerrar,
 * clic en el fondo para cerrar, bloqueo del scroll del body y devolución del foco al elemento que lo abrió.
 *
 * @param {object} options
 * @param {boolean} [options.isOpen=true] Si el diálogo está visible.
 * @param {Function} [options.onClose] Se llama con Esc o con clic en el fondo.
 * @param {{current: HTMLElement|null}} options.dialogRef Contenedor del diálogo (role="dialog", tabIndex={-1}).
 * @param {{current: HTMLElement|null}} [options.overlayRef] Fondo: un mousedown directamente sobre él cierra.
 * @param {boolean} [options.closeOnEscape=true]
 * @param {boolean} [options.closeOnBackdrop=true]
 * @param {boolean} [options.lockScroll=true]
 * @param {Function} [options.getInitialFocus] Devuelve el elemento que recibe el foco al abrir.
 * @param {{current: HTMLElement|null}} [options.returnFocusRef] Elemento que recibe el foco al cerrar
 *   (por defecto, el que tenía el foco al abrir).
 */
export default function useDialogA11y({
  isOpen = true,
  onClose,
  dialogRef,
  overlayRef,
  closeOnEscape = true,
  closeOnBackdrop = true,
  lockScroll = true,
  getInitialFocus,
  returnFocusRef
} = {}) {
  // Las opciones cambiantes se leen desde una ref para no reinstalar los listeners en cada render.
  const optionsRef = useRef({ onClose, closeOnEscape, closeOnBackdrop, getInitialFocus });

  useEffect(() => {
    optionsRef.current = { onClose, closeOnEscape, closeOnBackdrop, getInitialFocus };
  });

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    const token = {};
    openDialogs.push(token);
    const isTopmost = () => openDialogs[openDialogs.length - 1] === token;
    const opener = document.activeElement;
    const returnTarget = returnFocusRef?.current || null;
    const overlay = overlayRef?.current || null;

    if (lockScroll) acquireScrollLock();

    // Se enfoca en el siguiente cuadro, cuando el diálogo ya está pintado.
    const focusFrame = window.requestAnimationFrame(() => {
      const dialog = dialogRef?.current;
      if (!dialog || dialog.contains(document.activeElement)) return;
      const target = optionsRef.current.getInitialFocus?.()
        || dialog.querySelector('[data-autofocus]')
        || getFocusableElements(dialog)[0]
        || dialog;
      target.focus?.({ preventScroll: true });
    });

    const handleKeyDown = (event) => {
      if (!isTopmost()) return;
      const dialog = dialogRef?.current;
      if (!dialog) return;
      if (event.key === 'Escape') {
        const { closeOnEscape: canClose, onClose: close } = optionsRef.current;
        if (canClose && close) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
        return;
      }
      trapTabKey(event, dialog);
    };

    const handleOverlayMouseDown = (event) => {
      if (!isTopmost() || event.target !== overlay) return;
      const { closeOnBackdrop: canClose, onClose: close } = optionsRef.current;
      if (canClose && close) close();
    };

    document.addEventListener('keydown', handleKeyDown);
    overlay?.addEventListener('mousedown', handleOverlayMouseDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      overlay?.removeEventListener('mousedown', handleOverlayMouseDown);
      const index = openDialogs.indexOf(token);
      if (index !== -1) openDialogs.splice(index, 1);
      if (lockScroll) releaseScrollLock();

      // Devuelve el foco al elemento que abrió el diálogo, si sigue en la página y visible.
      const target = returnTarget || opener;
      if (target && target !== document.body && target.isConnected && isVisible(target)) {
        target.focus?.({ preventScroll: true });
      }
    };
    // Las refs son objetos estables; el resto de opciones se leen desde optionsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lockScroll]);
}
