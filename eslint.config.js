import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import svelte from 'eslint-plugin-svelte'
import globals from 'globals'
import ts from 'typescript-eslint'
import svelteConfig from './svelte.config.js'

/** Forbids imports from the given folders, with the reason. */
function keepOut(folders, message) {
  return {
    'no-restricted-imports': [
      'error',
      { patterns: [{ regex: `/(${folders.join('|')})/`, message }] },
    ],
  }
}

export default defineConfig([
  globalIgnores([
    '.agent-work',
    '.agents',
    '.claude',
    '.dev',
    '.impeccable',
    '.planning',
    '.plans',
    '.project',
    '.scratch',
    'dist',
    'playwright-report',
    'test-results',
  ]),
  js.configs.recommended,
  ts.configs.strict,
  svelte.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // TypeScript already reports unknown names.
      'no-undef': 'off',
      // State here is replaced, not edited in place, so plain classes will do.
      'svelte/prefer-svelte-reactivity': 'off',
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: { parser: ts.parser, svelteConfig },
    },
  },
  {
    files: ['src/shared/**'],
    rules: keepOut(
      ['app', 'features'],
      'Shared code must not depend on features.',
    ),
  },
  {
    files: ['src/features/**'],
    rules: keepOut(['app'], 'Features must not depend on the app around them.'),
  },
  {
    files: ['src/features/*/model/**'],
    rules: {
      ...keepOut(
        ['app', 'components', 'storage', 'ui'],
        'The model must not depend on the interface or on storage.',
      ),
      'no-restricted-globals': [
        'error',
        'document',
        'indexedDB',
        'localStorage',
        'navigator',
        'window',
      ],
    },
  },
  {
    files: ['src/storage/**'],
    rules: keepOut(
      ['app', 'components', 'ui'],
      'Storage must not depend on the interface.',
    ),
  },
])
