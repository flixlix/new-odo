import { defineConfig } from 'vite-plus';

/**
 * One strict rule set for every TypeScript file. Whole categories are errors,
 * so new Oxlint rules apply as soon as Vite+ is upgraded. Each rule turned off
 * below either contradicts another rule or only expresses taste that Oxfmt
 * already settles.
 */
export default defineConfig({
  fmt: {
    ignorePatterns: ['packages/db/migrations/**', 'apps/ios/**', 'pnpm-lock.yaml'],
    printWidth: 110,
    singleQuote: true,
    sortImports: {},
  },
  lint: {
    categories: {
      correctness: 'error',
      pedantic: 'error',
      perf: 'error',
      restriction: 'error',
      style: 'error',
      suspicious: 'error',
    },
    env: { browser: true, es2024: true, node: true },
    ignorePatterns: ['**/dist/**', '**/.vercel/**', 'packages/db/migrations/**', 'apps/ios/**'],
    options: { denyWarnings: true, reportUnusedDisableDirectives: 'error', typeAware: true, typeCheck: true },
    plugins: [
      'typescript',
      'unicorn',
      'oxc',
      'import',
      'promise',
      'node',
      'react',
      'jsx-a11y',
      'react-perf',
      'vitest',
    ],
    rules: {
      // Strictness on top of the categories.
      complexity: ['error', { max: 20 }],
      'max-depth': ['error', { max: 3 }],
      'max-params': ['error', { max: 5 }],
      'typescript/consistent-type-definitions': ['error', 'type'],
      'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      'typescript/explicit-function-return-type': ['error', { allowExpressions: true }],
      'typescript/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
      'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
      'max-lines': ['error', { max: 450, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
      'max-statements': ['error', { max: 30 }],
      'unicorn/max-nested-calls': ['error', { max: 7 }],

      // Modules have named exports, declared where they are defined.
      'import/no-named-export': 'off',
      'import/group-exports': 'off',
      'import/exports-last': 'off',
      'import/prefer-default-export': 'off',
      'import/unambiguous': 'off',
      // A Zod schema and the type inferred from it share a name on purpose.
      'no-redeclare': 'off',
      // `null` is a real value in JSON and SQL.
      'unicorn/no-null': 'off',
      'no-undefined': 'off',
      // These forbid modern syntax this code base is written in.
      'oxc/no-optional-chaining': 'off',
      'oxc/no-rest-spread-properties': 'off',
      'oxc/no-async-await': 'off',
      'oxc/no-map-spread': 'off',
      'oxc/no-barrel-file': 'off',
      'unicorn/no-array-reduce': 'off',
      'unicorn/no-array-callback-reference': 'off',
      'no-ternary': 'off',
      // Deep readonly parameters clash with the types of React, Drizzle and MapLibre.
      'typescript/prefer-readonly-parameter-types': 'off',
      // Geometry and physics are full of numbers, and a name rarely explains one better than its formula.
      'no-magic-numbers': 'off',
      'id-length': 'off',
      // Taste: Oxfmt owns the layout, and the remaining order carries meaning.
      'one-var': ['error', 'never'],
      'unicorn/number-literal-case': 'off',
      'sort-vars': 'off',
      'sort-keys': 'off',
      'sort-imports': 'off',
      'unicorn/no-nested-ternary': 'off',
      'init-declarations': 'off',
      // `Promise.resolve` in a function that must return a promise needs no `async`.
      'require-await': 'off',
      // Type imports stay separate from value imports.
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'node/callback-return': 'off',
      // Only makes sense inside a test file.
      'vitest/require-hook': 'off',
      'typescript/require-await': 'off',
    },
    overrides: [
      {
        // Node runs these, and only as ES modules.
        files: ['packages/db/**', 'apps/api/**', 'scripts/**'],
        rules: {
          'import/no-namespace': 'off',
          'import/no-nodejs-modules': 'off',
          'node/no-top-level-await': 'off',
          'react/function-component-definition': 'off',
          // Hono's own methods return its base class.
          'typescript/no-unsafe-class-instance-assignment': 'off',
          'unicorn/prefer-export-from': 'off',
        },
      },
      {
        files: ['**/*.test.ts', '**/*.test.tsx', '**/*.fixture.ts'],
        rules: {
          'max-lines': 'off',
          'max-lines-per-function': 'off',
          'vitest/require-test-timeout': 'off',
          'vitest/prefer-expect-assertions': 'off',
          // Explicit imports instead of globals.
          'vitest/no-importing-vitest-globals': 'off',
          'vitest/max-expects': 'off',
          'vitest/no-hooks': 'off',
          'vitest/no-conditional-in-test': 'off',
          // At odds with `vitest/prefer-strict-boolean-matchers`.
          'vitest/prefer-to-be-truthy': 'off',
          'vitest/prefer-to-be-falsy': 'off',
        },
      },
      {
        files: ['**/vite.config.ts', '**/*.config.ts'],
        rules: { 'import/no-default-export': 'off' },
      },
    ],
  },
  test: {
    projects: ['packages/*', 'apps/api', 'apps/web'],
  },
});
