import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildRoutePayload,
  createEmptyRouteForm,
  formatRouteStatus,
  formatRouteType,
  getRouteCode,
  getRouteStatusColor,
  getVehicleLabel,
  mapRouteToForm
} from './routeHelpers';

afterEach(() => {
  vi.useRealTimers();
});

describe('formularios de ruta', () => {
  it('formulario vacío con la fecha de hoy (hora local, no UTC)', () => {
    vi.useFakeTimers();
    // 23:30 hora local: en UTC puede ser ya el día siguiente.
    vi.setSystemTime(new Date(2026, 5, 15, 23, 30));
    const form = createEmptyRouteForm();
    expect(form.fecha_registro).toBe('2026-06-15');
    expect(form.fecha_entrega).toBe('2026-06-15');
    expect(form.tipo_unidad).toBe('gondola');
    expect(form.estatus).toBe('programada');
  });

  it('mapRouteToForm conserva ceros y recorta fechas', () => {
    const form = mapRouteToForm({
      conductor_id: 'c1',
      kilometros_programados: 0,
      valor_monetario: null,
      fecha_registro: '2026-06-01T00:00:00.000Z',
      estatus: 'entregada'
    });
    expect(form.conductor_id).toBe('c1');
    expect(form.kilometros_programados).toBe(0);
    expect(form.valor_monetario).toBe('');
    expect(form.fecha_registro).toBe('2026-06-01');
    expect(form.fecha_entrega).toBe('');
    expect(form.estatus).toBe('entregada');
    expect(mapRouteToForm(null).tipo_unidad).toBe('gondola');
  });

  it('buildRoutePayload convierte los campos numéricos', () => {
    const payload = buildRoutePayload({ origen: 'A', kilometros_programados: '12.5', metros_cubicos_enviados: '', valor_monetario: '1000' });
    expect(payload).toEqual({ origen: 'A', kilometros_programados: 12.5, metros_cubicos_enviados: 0, valor_monetario: 1000 });
  });
});

describe('etiquetas', () => {
  it('estatus y tipo', () => {
    expect(formatRouteStatus('en_proceso')).toBe('En proceso');
    expect(formatRouteStatus('otro')).toBe('otro');
    expect(formatRouteStatus()).toBe('Sin estatus');
    expect(formatRouteType('gondola')).toBe('Góndola');
    expect(formatRouteType(undefined)).toBe('Sin tipo');
  });

  it('color por estatus con gris por defecto', () => {
    expect(getRouteStatusColor('programada')).toBe('#f59e0b');
    expect(getRouteStatusColor('desconocido')).toBe('#6b7280');
  });

  it('vehículo y código de ruta', () => {
    expect(getVehicleLabel({ numero_economico: 'T-1', placa: 'P', tipo_carro: 'Tracto' })).toBe('T-1 - P - Tracto');
    expect(getVehicleLabel({ id: 'v-9' })).toBe('v-9');
    expect(getVehicleLabel(null)).toBe('Sin vehículo');
    expect(getRouteCode({ id: 'abcdef12-3456' })).toBe('ABCDEF12');
    expect(getRouteCode({ id: 42 })).toBe('42');
    expect(getRouteCode({})).toBe('SIN-ID');
  });
});
