import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig } from 'eslint/config';
import globals from 'globals';

export default defineConfig({
  files: ['**/*.{js,mjs,cjs}'],
  extends: [
    js.configs.recommended,
    stylistic.configs.customize({
      indent: 2,
      quotes: 'single',
      semi: true,
      jsx: false,
      braceStyle: '1tbs',
      arrowParens: true,
    }),
  ],
  languageOptions: { globals: globals.node },
  linterOptions: { reportUnusedDisableDirectives: 'error' },
  rules: {
    'curly': ['error', 'all'],
    'eqeqeq': ['error', 'always'],
    'no-var': 'error',
    'prefer-const': 'error',
    'object-shorthand': ['error', 'always'],
  },
});
