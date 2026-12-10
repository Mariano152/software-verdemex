import { useId } from 'react';
import { ALL_PERMISSIONS, PERMISSION_GROUPS } from './permissions.js';

// Casilla con estado "mixto" (algunos permisos del grupo marcados).
const setIndeterminate = (indeterminate) => (node) => {
  if (node) node.indeterminate = indeterminate;
};

export function PermissionSelector({ value, onChange, disabled = false }) {
  const selected = Array.isArray(value) ? value : [];
  const baseId = useId();
  const toggle = (permission) => onChange(selected.includes(permission) ? selected.filter((item) => item !== permission) : [...selected, permission]);

  const toggleGroup = (keys, allSelected) => {
    if (allSelected) {
      onChange(selected.filter((item) => !keys.includes(item)));
      return;
    }
    onChange([...selected, ...keys.filter((key) => !selected.includes(key))]);
  };

  const totalSelected = ALL_PERMISSIONS.filter((key) => selected.includes(key)).length;
  const allSelected = totalSelected === ALL_PERMISSIONS.length;

  return (
    <section className='form-section permission-selector'>
      <div className='permission-heading'>
        <div>
          <h3>Permisos del administrador</h3>
          <p>Selecciona exactamente las funciones que podrá utilizar esta cuenta.</p>
          <p className='permission-summary vx-num' aria-live='polite'>
            {totalSelected} de {ALL_PERMISSIONS.length} permisos seleccionados
          </p>
        </div>
        <label className='permission-all'>
          <input
            type='checkbox'
            ref={setIndeterminate(totalSelected > 0 && !allSelected)}
            checked={allSelected}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked ? ALL_PERMISSIONS : [])}
          />
          <span>Acceso completo</span>
        </label>
      </div>

      <div className='permission-groups'>
        {PERMISSION_GROUPS.map((group, groupIndex) => {
          const keys = group.items.map(([key]) => key);
          const groupCount = keys.filter((key) => selected.includes(key)).length;
          const groupAll = groupCount === keys.length;
          const groupId = `${baseId}-group-${groupIndex}`;

          return (
            <fieldset key={group.title} disabled={disabled} className={groupCount > 0 ? 'has-selection' : ''}>
              <legend id={groupId}>{group.title}</legend>
              <div className='permission-group-head'>
                <label className='permission-group-all'>
                  <input
                    type='checkbox'
                    ref={setIndeterminate(groupCount > 0 && !groupAll)}
                    checked={groupAll}
                    onChange={() => toggleGroup(keys, groupAll)}
                    aria-describedby={`${groupId}-count`}
                  />
                  <span>Todo el grupo</span>
                </label>
                <span id={`${groupId}-count`} className='permission-group-count vx-num'>
                  {groupCount}/{keys.length}
                </span>
              </div>
              <div className='permission-options'>
                {group.items.map(([key, label]) => (
                  <label key={key} className='permission-option'>
                    <input type='checkbox' checked={selected.includes(key)} onChange={() => toggle(key)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
    </section>
  );
}
