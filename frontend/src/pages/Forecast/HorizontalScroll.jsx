import { useLayoutEffect, useRef, useState } from 'react';

export default function HorizontalScroll({ label, children }) {
  const view = useRef(null);
  const [{ left, max }, setPosition] = useState({ left: 0, max: 0 });

  useLayoutEffect(() => {
    const node = view.current;
    const measure = () => setPosition({
      left: Math.round(node.scrollLeft),
      max: Math.max(0, node.scrollWidth - node.clientWidth)
    });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.firstElementChild);
    node.addEventListener('scroll', measure);
    measure();
    return () => {
      observer.disconnect();
      node.removeEventListener('scroll', measure);
    };
  }, []);

  const move = direction => {
    const node = view.current;
    node.scrollBy({ left: direction * Math.max(110, node.clientWidth / 2) });
  };

  return <div className="fc-scroll">
    {max > 0 && <div className="fc-scroll-tools">
      <button type="button" disabled={left <= 0} onClick={() => move(-1)} aria-label="Desplazar a la izquierda">←</button>
      <input type="range" min="0" max={max} value={left} aria-label={'Desplazamiento horizontal de ' + label}
        onChange={event => { view.current.scrollLeft = event.target.valueAsNumber; }} />
      <button type="button" disabled={left >= max} onClick={() => move(1)} aria-label="Desplazar a la derecha">→</button>
    </div>}
    <div ref={view} className="fc-table-wrap table-scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  </div>;
}
