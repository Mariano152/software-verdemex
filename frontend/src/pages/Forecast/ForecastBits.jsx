import { useId, useState } from 'react';
import { LuCircleCheck, LuCircleHelp, LuLock, LuLockOpen, LuClock } from 'react-icons/lu';
import { dayLabel, pctLabel, progressTone, statusText } from './forecastUtils';

/** Barra de avance accesible. value en % (puede pasar de 100; la barra se topa en 100). Sin valor: sin aria-valuenow. */
export function ProgressBar({ value, label, tone, size = 'md' }) {
  const hasValue = value !== null && value !== undefined;
  const width = hasValue ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div
      className={`fc-progress fc-progress--${size} fc-tone--${tone || progressTone(value)}`}
      role='progressbar'
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={hasValue ? Math.round(width) : undefined}
      aria-valuetext={hasValue ? pctLabel(value) : 'Sin meta capturada'}
    >
      <i style={{ width: `${width}%` }} />
    </div>
  );
}

/** Estado del mes / semana para el vendedor (incluye hora de cierre o de vencimiento). */
export function StatusPill({ status, kind = 'forecast' }) {
  if (!status) return null;
  const Icon = status.state === 'closed' ? LuLock : status.state === 'unlocked' || status.state === 'future' ? LuClock : LuLockOpen;
  return (
    <span className={`fc-pill fc-pill--${status.state}`}>
      <Icon aria-hidden='true' /> {statusText(status, { kind })}
    </span>
  );
}

/** Mosaico de KPI. */
export function Kpi({ label, value, hint, tone }) {
  return (
    <article className={`fc-kpi ${tone ? `fc-kpi--${tone}` : ''}`}>
      <span>{label}</span>
      <strong className='fc-num'>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </article>
  );
}

/** Avance de captura "n de m". */
export function Completeness({ captured, total, compact = false }) {
  const done = total > 0 && captured >= total;
  return (
    <span className={`fc-complete ${done ? 'is-done' : captured === 0 ? 'is-empty' : ''} ${compact ? 'is-compact' : ''}`}>
      {done ? <LuCircleCheck aria-hidden='true' /> : null}
      <b className='fc-num'>{captured}/{total}</b>{compact ? null : ' clientes'}
    </span>
  );
}

/** Definiciones de los porcentajes, plegadas tras «¿Cómo se calcula?» para no empujar la lista hacia abajo en móvil. */
export function Definitions({ spans }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className='fc-defs'>
      <button type='button' className='fc-link-btn fc-defs__toggle' aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <LuCircleHelp aria-hidden='true' /> ¿Cómo se calcula?
      </button>
      <p id={id} hidden={!open}>
        <b>% del forecast</b> = real del mes calendario ÷ forecast. <b>% del compromiso</b> = lo facturado a clientes con compromiso ÷ what-if (lo facturado a clientes sin compromiso se muestra aparte), donde el what-if es
        el compromiso semanal sumado en el mes{spans?.whatIf ? <> (semanas que inician en el mes: del <span className='fc-num'>{dayLabel(spans.whatIf.from)}</span> al <span className='fc-num'>{dayLabel(spans.whatIf.to)}</span>)</> : null}; el real se mide en esas mismas semanas.
      </p>
    </div>
  );
}
