import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LuLock, LuX } from 'react-icons/lu';
import useDialogA11y from '../../hooks/useDialogA11y';
import { missingBySeller, monthName } from './forecastUtils';

/**
 * Confirmación de "Cerrar mes": lista a los vendedores con clientes sin forecast.
 * onConfirm(reopenAfter) cierra el mes; con reopenAfter=true el padre abre después el modal de reapertura.
 */
export default function CloseMonthDialog({ isOpen, onClose, onConfirm, period, sellers = [], partial = false, saving }) {
  const titleId = useId();
  const descId = useId();
  const overlayRef = useRef(null);
  const dialogRef = useRef(null);
  useDialogA11y({ isOpen, onClose: saving ? undefined : onClose, dialogRef, overlayRef });
  if (!isOpen || typeof document === 'undefined') return null;

  const missing = missingBySeller(sellers);
  const totalMissing = missing.reduce((sum, s) => sum + s.missing, 0);

  return createPortal(
    <div ref={overlayRef} className='fc-modal-overlay' role='presentation'>
      <section ref={dialogRef} className='fc-modal' role='dialog' aria-modal='true' aria-labelledby={titleId} aria-describedby={descId} tabIndex={-1}>
        <header className='fc-modal__head'>
          <span className='fc-modal__icon fc-modal__icon--danger' aria-hidden='true'><LuLock /></span>
          <div>
            <span className='fc-eyebrow'>Forecast del mes</span>
            <h2 id={titleId}>¿Cerrar el forecast de {monthName(period.month)}?</h2>
          </div>
          <button type='button' className='fc-icon-btn' onClick={onClose} aria-label='Cancelar' disabled={saving}><LuX aria-hidden='true' /></button>
        </header>
        <div className='fc-modal__body'>
          <p id={descId}>Nadie podrá modificar su forecast de este mes y se cerrarán las reaperturas activas del mes. Después puedes reabrirlo a una persona.</p>
          {missing.length ? (
            <div className='fc-close-missing'>
              <p><strong>{totalMissing} cliente{totalMissing === 1 ? '' : 's'} sin forecast</strong>{partial ? ' (solo del vendedor filtrado)' : ''}:</p>
              <ul>
                {missing.map((s) => <li key={s.sellerUserId}><span>{s.name}</span><b className='fc-num'>faltan {s.missing}</b></li>)}
              </ul>
            </div>
          ) : <p className='fc-help'>Todos los vendedores capturaron su forecast.</p>}
          <div className='fc-modal__actions fc-modal__actions--stack'>
            <button type='button' className='fc-btn fc-btn--ghost' onClick={onClose} disabled={saving} data-autofocus>Cancelar</button>
            {missing.length ? <button type='button' className='fc-btn fc-btn--ghost' onClick={() => onConfirm(true)} disabled={saving}>Cerrar y reabrir a un vendedor</button> : null}
            <button type='button' className='fc-btn fc-btn--danger' onClick={() => onConfirm(false)} disabled={saving}>{saving ? 'Cerrando…' : 'Cerrar mes'}</button>
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
