import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuKeyRound, LuX } from 'react-icons/lu';
import useDialogA11y from '../../hooks/useDialogA11y';
import { apiRequest } from '../../lib/apiClient';

export default function ChangePasswordModal({ open, onClose }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const overlayRef = useRef(null);
  const dialogRef = useRef(null);

  const close = () => {
    if (saving) return;
    setForm({ currentPassword: '', newPassword: '', confirmation: '' });
    setError(''); setSuccess(''); onClose();
  };
  useDialogA11y({ isOpen: open, onClose: close, dialogRef, overlayRef, closeOnEscape: !saving, closeOnBackdrop: !saving });

  if (!open) return null;
  const update = (event) => setForm((value) => ({ ...value, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (form.newPassword.length < 8) { setError('La nueva contraseña debe tener al menos 8 caracteres.'); return; }
    if (form.newPassword !== form.confirmation) { setError('Las contraseñas nuevas no coinciden.'); return; }
    setSaving(true);
    try {
      const result = await apiRequest('/auth/change-password', { method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      setSuccess(result.message || 'Contraseña actualizada correctamente.');
      setForm({ currentPassword: '', newPassword: '', confirmation: '' });
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  };

  return createPortal(
    <div className='account-modal' ref={overlayRef}>
      <section ref={dialogRef} className='account-modal__dialog' role='dialog' aria-modal='true' aria-labelledby='password-title' tabIndex={-1}>
        <header><span className='account-modal__icon' aria-hidden='true'><LuKeyRound /></span><div><h2 id='password-title'>Cambiar contraseña</h2><p>Actualiza la contraseña de tu cuenta.</p></div><button type='button' onClick={close} disabled={saving} aria-label='Cerrar'><LuX /></button></header>
        <form onSubmit={submit}>
          <label><span>Contraseña actual</span><input data-autofocus type='password' name='currentPassword' value={form.currentPassword} onChange={update} autoComplete='current-password' required /></label>
          <label><span>Nueva contraseña</span><input type='password' name='newPassword' value={form.newPassword} onChange={update} autoComplete='new-password' minLength={8} required /><small>Mínimo 8 caracteres.</small></label>
          <label><span>Confirmar nueva contraseña</span><input type='password' name='confirmation' value={form.confirmation} onChange={update} autoComplete='new-password' minLength={8} required /></label>
          {error ? <p className='account-modal__message is-error' role='alert'>{error}</p> : null}
          {success ? <p className='account-modal__message is-success' role='status'>{success}</p> : null}
          <footer><button type='button' className='account-modal__cancel' onClick={close} disabled={saving}>Cancelar</button><button type='submit' className='account-modal__save' disabled={saving}>{saving ? 'Guardando…' : 'Cambiar contraseña'}</button></footer>
        </form>
      </section>
    </div>, document.body
  );
}
