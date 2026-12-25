import tseslint from 'typescript-eslint';

/** Layers, top to bottom: cli > integrations > feature modules > core. Imports only point down. */
const features = ['extractors', 'analyzers', 'diagrammers', 'reporters'];
const forbidden = {
  core: ['cli', 'integrations', ...features],
  integrations: ['cli'],
  ...Object.fromEntries(features.map((f) => [f, ['cli', 'integrations', ...features.filter((o) => o !== f)]])),
  // Reports embed pictures, so they may use the renderer.
  reporters: ['cli', 'integrations', 'extractors', 'analyzers'],
};

export default tseslint.config(
  { ignores: ['plugin/lib/**', 'coverage/**', 'test/fixtures/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'error', '@typescript-eslint/no-non-null-assertion': 'error' },
  },
  ...Object.entries(forbidden).map(([layer, others]) => ({
    files: [`src/${layer}/**/*.ts`],
    ignores: ['**/tests/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: others.map((other) => ({
            group: [`**/${other}/**`],
            message: `${layer} must not import ${other}.`,
          })),
        },
      ],
    },
  })),
  { files: ['**/tests/**', 'test/**'], rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
);
