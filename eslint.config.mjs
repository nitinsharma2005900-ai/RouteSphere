import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
export default [
  {ignores:['node_modules/**','.next/**','.vercel/**','app/globals*','artifacts/**','test-results/**']},
  {files:['**/*.js','**/*.mjs'],languageOptions:{globals:{...globals.node,...globals.browser}},rules:{...js.configs.recommended.rules}},
  {files:['**/*.ts','**/*.tsx'],languageOptions:{parser:ts.parser,globals:{...globals.browser,...globals.node}},plugins:{'react-hooks':hooks},rules:{'react-hooks/rules-of-hooks':'error','no-unreachable':'error','no-dupe-keys':'error','no-constant-condition':'error'}}
];
