import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'src/api/schema.d.ts', '.impeccable'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // fetch живёт только в src/api — см. frontend-conventions.
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Используйте src/api.' }],
    },
  },
  {
    files: ['src/api/**/*.ts', '**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'no-restricted-globals': 'off', 'react-refresh/only-export-components': 'off' },
  },
  {
    // Провайдер и его хук живут рядом — так читается проще, чем два файла.
    files: ['src/auth/AuthContext.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
)
