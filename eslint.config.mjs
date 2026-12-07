import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results', 'scripts', '*.mjs'] },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['src/project/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['../*', 'lit', 'lit/*', 'mediabunny'] }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'indexedDB'],
    },
  },
);
