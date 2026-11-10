import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
export default ts.config(
  {
    ignores: [
      'node_modules/**',
      '.build/**',
      'www/**',
      'types/**',
      'example/platforms/**',
      'example/plugins/**',
      'example/node_modules/**',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['**/*.js', '**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, FCM: 'readonly' },
    },
  },
);
