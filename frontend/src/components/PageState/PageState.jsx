import { LuCircleAlert, LuInbox } from 'react-icons/lu';

// Piezas compartidas de página (estilos en index.css, prefijo vx-).

/** Encabezado de página: h1, texto de apoyo opcional y acciones a la derecha (abajo en móvil). */
export function PageHeader({ title, caption, eyebrow, actions, className = '', titleId }) {
  return (
    <header className={`vx-page-header ${className}`.trim()}>
      <div className="vx-page-header__text">
        {eyebrow ? <span className="vx-page-header__eyebrow">{eyebrow}</span> : null}
        <h1 id={titleId}>{title}</h1>
        {caption ? <p className="vx-page-header__caption">{caption}</p> : null}
      </div>
      {actions ? <div className="vx-page-header__actions">{actions}</div> : null}
    </header>
  );
}

/** Estado vacío o de error con icono, título, texto y acción opcional. */
export function PageState({ variant = 'empty', icon, title, text, action, boxed = false, className = '' }) {
  const isError = variant === 'error';
  const Icon = icon || (isError ? LuCircleAlert : LuInbox);
  return (
    <div
      className={`vx-state ${isError ? 'vx-state--error' : ''} ${boxed ? 'vx-state--boxed' : ''} ${className}`.replace(/\s+/g, ' ').trim()}
      role={isError ? 'alert' : undefined}
    >
      <span className="vx-state__icon" aria-hidden="true"><Icon /></span>
      {title ? <p className="vx-state__title">{title}</p> : null}
      {text ? <p className="vx-state__text">{text}</p> : null}
      {action ? <div className="vx-state__actions">{action}</div> : null}
    </div>
  );
}

/** Skeleton de carga: mosaicos de KPI y paneles. Anuncia el estado a lectores de pantalla. */
export function PageSkeleton({ tiles = 4, panels = 2, rows = 0, label = 'Cargando información…' }) {
  return (
    <div className="vx-skeleton-group" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {tiles > 0 ? (
        <div className="vx-skeleton-grid" aria-hidden="true">
          {Array.from({ length: tiles }, (_, index) => <span key={`t${index}`} className="vx-skeleton vx-skeleton--tile" />)}
        </div>
      ) : null}
      {panels > 0 ? (
        <div className="vx-skeleton-grid" aria-hidden="true">
          {Array.from({ length: panels }, (_, index) => <span key={`p${index}`} className="vx-skeleton vx-skeleton--panel" />)}
        </div>
      ) : null}
      {rows > 0 ? (
        <div className="vx-skeleton-group" aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => <span key={`r${index}`} className="vx-skeleton vx-skeleton--row" />)}
        </div>
      ) : null}
    </div>
  );
}
