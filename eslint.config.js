const js = require('@eslint/js');

module.exports = [
  { ignores: ['**/node_modules/', '.claude/', '.cursor/', '.github/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { __dirname: 'readonly', console: 'readonly', process: 'readonly' },
    },
    rules: {
      'prefer-const': 'error',
      'no-var': 'error',
      'prefer-template': 'error',
    },
  },
];
