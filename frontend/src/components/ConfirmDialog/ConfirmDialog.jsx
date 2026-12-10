import { useId, useRef } from 'react';
import useDialogA11y from '../../hooks/useDialogA11y';
import { createPortal } from 'react-dom';
import { LuFileText, LuTriangleAlert } from 'react-icons/lu';
import './ConfirmDialog.css';

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  eyebrow = 'Confirmar acción',
  fileName,
  count,
  itemLabel = 'registros',
  confirmLabel = 'Confirmar',
  note = 'Los registros aparecerán en el historial y podrás verlos, editarlos o eliminarlos.',
  tone = 'success',
  loading = false,
  onConfirm,
  onCancel
}) {
  const titleId = useId();
  const messageId = useId();
  const overlayRef = useRef(null);
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  // Mientras se procesa (loading) no se puede cerrar con Esc ni con clic en el fondo.
  useDialogA11y({
    isOpen,
    onClose: loading ? undefined : onCancel,
    dialogRef,
    overlayRef,
    // En confirmaciones, el foco inicial va a "Cancelar" (la opción segura).
    getInitialFocus: () => cancelRef.current
  });

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div ref={overlayRef} className='confirm-dialog-overlay' role='presentation'>
      <section
        ref={dialogRef}
        className={`confirm-dialog confirm-dialog-${tone}`}
        role={tone === 'danger' ? 'alertdialog' : 'dialog'}
        aria-modal='true'
        aria-labelledby={titleId}
        aria-describedby={messageId}
        aria-busy={loading || undefined}
        tabIndex={-1}
      >
        <div className='confirm-dialog-icon' aria-hidden='true'>
          {tone === 'danger' ? <LuTriangleAlert /> : <LuFileText />}
        </div>

        <div className='confirm-dialog-copy'>
          <span className='confirm-dialog-eyebrow'>{eyebrow}</span>
          <h2 id={titleId}>{title}</h2>
          <p id={messageId}>{message}</p>
        </div>

        {(fileName || count !== undefined) && (
          <div className='confirm-dialog-summary'>
            {fileName && <div><span>Archivo</span><strong title={fileName}>{fileName}</strong></div>}
            {count !== undefined && <div><span>Listos para importar</span><strong>{count} {itemLabel}</strong></div>}
          </div>
        )}

        {note && <div className='confirm-dialog-note'>{note}</div>}

        <div className='confirm-dialog-actions'>
          <button ref={cancelRef} type='button' className='confirm-dialog-cancel' onClick={onCancel} disabled={loading}>
            Cancelar
          </button>
          <button type='button' className='confirm-dialog-submit' onClick={onConfirm} disabled={loading}>
            {loading ? <span className='confirm-dialog-spinner' aria-hidden='true' /> : null}
            {loading ? 'Importando...' : confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
}
