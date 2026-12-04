import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Math functions whose results are not guaranteed to be bit-identical across JS engines.
// The simulation sticks to + - * / and Math.sqrt, which IEEE 754 defines exactly.
const ENGINE_DEPENDENT_MATH = [
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
];

export default defineConfig(
  { ignores: ['dist/', 'coverage/', 'prototype/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['tools/**', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // src/core and src/meta must stay pure and deterministic: see docs/architecture.md §3.
    files: ['src/core/**/*.ts', 'src/meta/**/*.ts'],
    ignores: ['src/core/**/*.test.ts', 'src/meta/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['three', 'three/*'], message: 'src/core must not depend on rendering.' },
            {
              group: ['**/render/**', '**/ui/**', '**/app/**', '**/audio/**', '**/platform/**'],
              message: 'src/core and src/meta must not depend on outer layers.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'localStorage',
          'performance',
          'requestAnimationFrame',
          'setTimeout',
          'setInterval',
          'crypto',
        ].map((name) => ({ name, message: 'src/core must not touch the host environment.' })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use a seeded stream from core/rng.ts.' },
        { object: 'Date', property: 'now', message: 'Time is passed in, never read, inside core.' },
        ...ENGINE_DEPENDENT_MATH.map((property) => ({
          object: 'Math',
          property,
          message: 'Not bit-identical across engines. Use + - * / and Math.sqrt in core.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
          message: 'Exponentiation is not bit-identical across engines. Multiply instead.',
        },
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'Time is passed in, never read, inside core.',
        },
      ],
    },
  },
);
