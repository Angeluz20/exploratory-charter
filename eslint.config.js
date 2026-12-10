import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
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
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['proxy/**/*.js', 'vite.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: [
      'src/contexts/AppContext.jsx',
      'src/i18n/index.jsx',
      'src/components/SetupScreen.jsx',
      'src/components/SessionStats.jsx',
      'src/components/EvidenceEditor.jsx',
      'src/components/ui/button.jsx',
      'src/components/ui/badge.jsx',
    ],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
