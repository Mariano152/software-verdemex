import { useId, useState } from 'react';
import { LuChevronDown, LuSlidersHorizontal } from 'react-icons/lu';

// Panel de filtros: en teléfono y tableta se pliega detrás de un botón (con el número de filtros
// activos); desde 1024px se muestra siempre abierto y el botón se oculta. Estilos en index.css (vx-filters).
export default function FilterPanel({ children, activeCount = 0, label = 'Filtros', className = '' }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();

  return (
    <div className={`vx-filters ${open ? 'is-open' : ''} ${className}`.replace(/\s+/g, ' ').trim()}>
      <button
        type='button'
        className='vx-filters__toggle'
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        <LuSlidersHorizontal aria-hidden='true' />
        <span>{open ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}</span>
        {activeCount > 0 ? (
          <span className='vx-filters__count vx-num'>
            {activeCount}
            <span className='sr-only'>{activeCount === 1 ? ' filtro activo' : ' filtros activos'}</span>
          </span>
        ) : null}
        <LuChevronDown className='vx-filters__chevron' aria-hidden='true' />
      </button>
      <div id={bodyId} className='vx-filters__body'>
        {children}
      </div>
    </div>
  );
}
