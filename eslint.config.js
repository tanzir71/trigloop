import js from '@eslint/js'
import ts from 'typescript-eslint'
const limits = (files, ...forbidden) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: forbidden.flatMap((pkg) => [
          '@trigloop/' + pkg,
          '@trigloop/' + pkg + '/*',
          '**/' + pkg + '/src/**',
        ]),
      },
    ],
  },
})
export default ts.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.*/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  limits(['packages/ui/src/**/*'], 'schema', 'templating', 'engine', 'db', 'schema-form'),
  limits(
    ['apps/{web,cli}/src/**/*', 'packages/{schema-form,mcp,client}/src/**/*'],
    'db',
    'engine',
    'worker',
    'api',
  ),
  limits(
    ['packages/{schema,templating}/src/**/*'],
    'db',
    'engine',
    'ui',
    'schema-form',
    'web',
    'api',
  ),
)
