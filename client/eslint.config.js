import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import react from 'eslint-plugin-react'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: { react },
    rules: {
      // jsx-uses-vars lets no-unused-vars see components used in JSX, so an unused import such as an icon is
      // reported (previously every capitalised name was skipped). React itself may stay imported.
      'react/jsx-uses-vars': 'error',
      'no-unused-vars': ['error', { varsIgnorePattern: '^(React$|_)' }],
    },
  },
  // Tests and build tooling run in Node, not in the browser.
  {
    files: ['tests/**/*.{js,mjs}', '*.config.js', 'offlineWorkerPlugin.js'],
    languageOptions: { globals: { ...globals.node } },
  },
])
