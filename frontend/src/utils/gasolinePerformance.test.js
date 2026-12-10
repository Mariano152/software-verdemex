import { describe, expect, it } from 'vitest';
import { getGasolinePerformanceStatus } from './gasolinePerformance';

const parameters = {
  rendimiento_objetivo_km_l: '10',
  porcentaje_precaucion_menor: '5',
  porcentaje_precaucion_mayor: '15'
};

const status = (litros, kilometros_recorridos, params = parameters) =>
  getGasolinePerformanceStatus({ record: { litros, kilometros_recorridos }, parameters: params });

describe('getGasolinePerformanceStatus', () => {
  it('verde cuando la desviación está dentro de la precaución menor', () => {
    const result = status(100, 1000);
    expect(result.key).toBe('green');
    expect(result.label).toBe('Rendimiento correcto');
    expect(result.className).toBe('gasoline-performance-green');
    expect(result.detail).toBe('10 km/L vs meta 10 km/L');
  });

  it('el límite de la precaución menor sigue siendo verde', () => {
    expect(status(100, 1050).key).toBe('green');
    expect(status(100, 950).key).toBe('green');
  });

  it('amarillo entre la precaución menor y la mayor', () => {
    const result = status(100, 920);
    expect(result.key).toBe('yellow');
    expect(result.label).toBe('Precaución menor');
    expect(result.detail).toContain('desviación de 8%');
  });

  it('rojo arriba de la precaución mayor (también si rinde de más)', () => {
    expect(status(100, 800).key).toBe('red');
    const high = status(100, 1300);
    expect(high.key).toBe('red');
    expect(high.label).toBe('Precaución mayor');
    expect(high.detail).toContain('desviación crítica de 30%');
  });

  it('0 km recorridos es una desviación del 100% (rojo)', () => {
    expect(status(50, 0).key).toBe('red');
  });

  it('neutral cuando faltan parámetros o datos', () => {
    expect(status(100, 1000, {}).key).toBe('neutral');
    expect(status(100, 1000, { ...parameters, rendimiento_objetivo_km_l: '0' }).key).toBe('neutral');
    expect(status(100, 1000, { ...parameters, porcentaje_precaucion_menor: '' }).key).toBe('neutral');
    expect(status(0, 1000).key).toBe('neutral');
    expect(status(null, 1000).key).toBe('neutral');
    expect(status(100, -5).key).toBe('neutral');
    expect(status(100, 'abc').key).toBe('neutral');
    expect(getGasolinePerformanceStatus({}).label).toBe('Sin evaluar');
  });
});
