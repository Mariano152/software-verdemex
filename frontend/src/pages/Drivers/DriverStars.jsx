import { buildDriverStars } from './driverFormatting';

// Estrellas del rating (escala 0–10 → 0–5 estrellas) con un nombre legible para lectores de pantalla.
export default function DriverStars({ rating, className = '' }) {
  const stars = buildDriverStars(rating);
  const filled = (stars.match(/★/g) || []).length;
  return (
    <span className={`driver-stars ${className}`.trim()} role='img' aria-label={`${filled} de 5 estrellas`}>
      {stars}
    </span>
  );
}
