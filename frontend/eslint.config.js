import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// CLAUDE.md 개인정보 규칙 2: src/core/(파서·지표·린터)에는 네트워크 코드를 넣지 않는다.
const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts'].map(
  (name) => ({ name, message: 'src/core/에는 네트워크 코드를 넣지 않습니다 (CLAUDE.md 개인정보 규칙 2).' }),
);

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: { ...globals.browser, ...globals.worker } },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...NETWORK_GLOBALS],
      'no-restricted-properties': [
        'error',
        { object: 'navigator', property: 'sendBeacon', message: 'src/core/에는 네트워크 코드를 넣지 않습니다.' },
        { object: 'self', property: 'fetch', message: 'src/core/에는 네트워크 코드를 넣지 않습니다.' },
        { object: 'globalThis', property: 'fetch', message: 'src/core/에는 네트워크 코드를 넣지 않습니다.' },
        { object: 'window', property: 'fetch', message: 'src/core/에는 네트워크 코드를 넣지 않습니다.' },
      ],
    },
  },
);
