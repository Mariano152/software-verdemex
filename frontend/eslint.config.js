import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: {
      'jsx-a11y': jsxA11y,
    },
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      // jsx-a11y: reglas recomendadas con su severidad original ('error').
      ...jsxA11y.flatConfigs.recommended.rules,
      // Las tablas anchas van en <div className="table-scroll" role="region" aria-label="…" tabIndex={0}>:
      // un área desplazable con nombre debe poder recibir foco para moverse con el teclado (WCAG 2.1.1).
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel', 'region'], allowExpressionValues: true }],
      // Las zonas de carga de archivos envuelven el texto visible en <div><strong>…</strong></div> (profundidad 3).
      'jsx-a11y/label-has-associated-control': ['error', { depth: 3 }],
    },
  },
])
