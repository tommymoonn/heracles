import eslint from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

const localAndGeneratedPaths = [
  '.agent-work',
  '.dev',
  '.planning',
  '.project',
  '.scratch',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
]

export default defineConfig([
  globalIgnores(localAndGeneratedPaths),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strict,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
    },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/features/**'],
              message: 'shared code must not depend on feature modules',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/workout/model/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'document',
          message: 'workout model code must remain DOM-independent',
        },
        {
          name: 'indexedDB',
          message: 'workout model code must remain storage-independent',
        },
        {
          name: 'localStorage',
          message: 'workout model code must remain storage-independent',
        },
        {
          name: 'sessionStorage',
          message: 'workout model code must remain storage-independent',
        },
        {
          name: 'navigator',
          message: 'workout model code must remain DOM-independent',
        },
        {
          name: 'window',
          message: 'workout model code must remain DOM-independent',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              message: 'workout model code must remain React-independent',
            },
            {
              name: 'react-dom',
              message: 'workout model code must remain React-independent',
            },
          ],
          patterns: [
            {
              group: [
                'react/*',
                'react-dom/*',
                '**/app/**',
                '**/components/**',
                '**/shared/ui/**',
                '**/storage/**',
              ],
              message:
                'workout model code must remain UI and storage independent',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/storage/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              message: 'storage code must remain UI-independent',
            },
            {
              name: 'react-dom',
              message: 'storage code must remain UI-independent',
            },
          ],
          patterns: [
            {
              group: [
                'react/*',
                'react-dom/*',
                '**/app/**',
                '**/features/**/components/**',
                '**/shared/ui/**',
              ],
              message: 'storage code must not import UI modules',
            },
          ],
        },
      ],
    },
  },
])
