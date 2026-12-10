import { describe, expect, it } from 'vitest';
import {
  getVehicleDescriptionLabel,
  getVehicleIdentifier,
  getVehicleSecondaryLabel,
  getVehicleSelectorLabel
} from './vehicleLabels';

const vehicle = {
  numero_economico: ' T-01 ',
  placa: 'ABC-123',
  tipo_carro: 'Tracto',
  descripcion: 'Tracto rojo',
  propietario_nombre: 'Verdemex'
};

describe('vehicleLabels', () => {
  it('identificador: número económico, luego placa, luego texto por defecto', () => {
    expect(getVehicleIdentifier(vehicle)).toBe('T-01');
    expect(getVehicleIdentifier({ placa: 'XYZ-9' })).toBe('XYZ-9');
    expect(getVehicleIdentifier({ numero_economico: '  ' })).toBe('Sin número económico');
    expect(getVehicleIdentifier(null)).toBe('Sin número económico');
  });

  it('etiqueta secundaria: placa y tipo', () => {
    expect(getVehicleSecondaryLabel(vehicle)).toBe('ABC-123 - Tracto');
    expect(getVehicleSecondaryLabel({ tipo_carro: 'Pipa' })).toBe('Pipa');
    expect(getVehicleSecondaryLabel({})).toBe('Sin datos');
  });

  it('descripción: descripción, luego propietario', () => {
    expect(getVehicleDescriptionLabel(vehicle)).toBe('Tracto rojo');
    expect(getVehicleDescriptionLabel({ propietario_nombre: 'Juan' })).toBe('Juan');
    expect(getVehicleDescriptionLabel({})).toBe('Sin descripción');
  });

  it('selector: une todo lo disponible', () => {
    expect(getVehicleSelectorLabel(vehicle)).toBe('T-01 - ABC-123 - Tracto - Tracto rojo');
    expect(getVehicleSelectorLabel({ placa: 'P1' })).toBe('P1 - Sin descripción');
  });
});
