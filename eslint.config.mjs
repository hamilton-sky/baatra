import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['server/dist/**', 'web/dist/**'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-empty': 'error',
      'no-unreachable': 'error',
      'no-unused-vars': ['error', { args: 'none' }],
    },
    files: ['**/*.mjs'],
  },
);
