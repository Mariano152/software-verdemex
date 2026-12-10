import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuLockOpen, LuX } from 'react-icons/lu';
import useDialogA11y from '../../hooks/useDialogA11y';
import { DURATION_OPTIONS, WEEK_OPTIONS, monthName, pastWeeks, weekLabel } from './forecastUtils';

/**
 * Reabrir para UN vendedor: el forecast del mes (si está cerrado) o el what-if de una semana pasada.
 * onSubmit({ type, sellerUserId, year, month, weekStart, duration }) debe devolver una promesa.
 */
export default function ReopenModal({ isOpen, onClose, onSubmit, sellers = [], defaultSellerId, defaultType, period, currentWeek, saving }) {
  const titleId = useId();
  const overlayRef = useRef(null);
  const dialogRef = useRef(null);
  const weeks = pastWeeks(currentWeek, WEEK_OPTIONS);
  const monthLocked = Boolean(period?.is_locked || period?.ended); // cerrado a mano o porque el mes terminó
  const [sellerUserId, setSellerUserId] = useState(String(defaultSellerId || sellers[0]?.id || ''));
  const [type, setType] = useState(defaultType || (monthLocked ? 'forecast' : 'what-if'));
  const [weekStart, setWeekStart] = useState(weeks[0] || '');
  const [duration, setDuration] = useState('24h');
  const [error, setError] = useState('');

  useDialogA11y({ isOpen, onClose: saving ? undefined : onClose, dialogRef, overlayRef });
  if (!isOpen || typeof document === 'undefined') return null;

  const submit = async (event) => {
    event.preventDefault();
    if (!sellerUserId) { setError('Elige un vendedor.'); return; }
    if (type === 'forecast' && !monthLocked) { setError('El mes sigue abierto para todos; no hace falta reabrirlo.'); return; }
    setError('');
    try {
      await onSubmit({ type, sellerUserId: Number(sellerUserId), year: period.year, month: period.month, weekStart: type === 'what-if' ? weekStart : undefined, duration });
    } catch (submitError) {
      setError(submitError.message || 'No se pudo reabrir. Inténtalo de nuevo.');
    }
  };

  return createPortal(
    <div ref={overlayRef} className='fc-modal-overlay' role='presentation'>
      <section ref={dialogRef} className='fc-modal' role='dialog' aria-modal='true' aria-labelledby={titleId} tabIndex={-1}>
        <header className='fc-modal__head'>
          <span className='fc-modal__icon' aria-hidden='true'><LuLockOpen /></span>
          <div>
            <span className='fc-eyebrow'>Reapertura temporal</span>
            <h2 id={titleId}>Reabrir captura para un vendedor</h2>
          </div>
          <button type='button' className='fc-icon-btn' onClick={onClose} aria-label='Cerrar' disabled={saving}><LuX aria-hidden='true' /></button>
        </header>
        <form className='fc-modal__body' onSubmit={submit} noValidate>
          <label className='fc-field'>
            <span>Vendedor</span>
            <select value={sellerUserId} onChange={(e) => setSellerUserId(e.target.value)} required data-autofocus>
              {sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}{seller.role === 'admin' ? ' (admin)' : ''}</option>)}
            </select>
          </label>

          <fieldset className='fc-choice'>
            <legend>¿Qué quieres reabrir?</legend>
            <label className={`fc-choice__opt ${!monthLocked ? 'is-disabled' : ''}`}>
              <input type='radio' name='reopen-type' value='forecast' checked={type === 'forecast'} onChange={() => setType('forecast')} disabled={!monthLocked} />
              <span><strong>Forecast de {monthName(period.month)} {period.year}</strong>
                <small>{monthLocked ? 'Solo esta persona podrá editar su forecast del mes.' : 'El mes está abierto para todos.'}</small></span>
            </label>
            <label className='fc-choice__opt'>
              <input type='radio' name='reopen-type' value='what-if' checked={type === 'what-if'} onChange={() => setType('what-if')} />
              <span><strong>What-if de una semana pasada</strong><small>Para corregir el compromiso de una semana que ya cerró.</small></span>
            </label>
          </fieldset>

          {type === 'what-if' ? (
            <label className='fc-field'>
              <span>Semana</span>
              <select value={weekStart} onChange={(e) => setWeekStart(e.target.value)}>
                {weeks.map((week) => <option key={week} value={week}>{weekLabel(week)}</option>)}
              </select>
            </label>
          ) : null}

          <fieldset className='fc-choice fc-choice--row'>
            <legend>Duración</legend>
            {DURATION_OPTIONS.map((option) => (
              <label key={option.value} className='fc-chip-radio'>
                <input type='radio' name='reopen-duration' value={option.value} checked={duration === option.value} onChange={() => setDuration(option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
          <p className='fc-help'>Al vencer, la captura se cierra sola. Puedes cerrarla antes desde «Reaperturas activas».</p>

          {error ? <p className='fc-form-error' role='alert'>{error}</p> : null}
          <div className='fc-modal__actions'>
            <button type='button' className='fc-btn fc-btn--ghost' onClick={onClose} disabled={saving}>Cancelar</button>
            <button type='submit' className='fc-btn fc-btn--primary' disabled={saving}>{saving ? 'Reabriendo…' : 'Reabrir'}</button>
          </div>
        </form>
      </section>
    </div>,
    document.body
  );
}
