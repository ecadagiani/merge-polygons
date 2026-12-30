const js = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');

module.exports = defineConfig(
  { ignores: ['**/node_modules/', 'dist/', '.claude/', '.cursor/', '.github/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    files: ['**/*.ts', '**/*.mts'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-require-imports': ['error', { allow: ['/package\\.json$'] }],
      // Node.js runs the tests and the example without checking the types: it crashes on a type imported as a value
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    rules: {
      'prefer-const': 'error',
      'no-var': 'error',
      'prefer-template': 'error',
    },
  },
);
