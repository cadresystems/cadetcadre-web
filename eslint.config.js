import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: {
      react,
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      // Without this, no-unused-vars can't see that <motion.div> etc. (a
      // lowercase identifier only ever used inside JSX) actually uses the
      // `motion` import - it flags it as dead code. Confirmed the hard way:
      // trusting that false positive briefly stripped a live `motion` import
      // from working pages before this got caught. This rule teaches
      // no-unused-vars to recognize JSX element/member-expression usage.
      'react/jsx-uses-vars': 'error',
      // React Compiler advisory rules (eslint-plugin-react-hooks v6+). They
      // flag patterns that work today (syncing state from props/location in
      // an effect, reading refs during render). Rewriting them all at once
      // risks behavior changes, so they stay visible as warnings and get
      // fixed as each file is touched.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      // Only affects hot reload in `vite dev` (files that export a hook or
      // constant next to a component do a full reload instead). No effect on
      // the production build.
      'react-refresh/only-export-components': 'warn',
    },
  },
  // Text typed by a person must never become HTML. React escapes everything it
  // renders; these are the ways around it. See docs/SECURITY.md.
  {
    files: ['src/**/*.{js,jsx}'],
    rules: {
      'react/no-danger': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-restricted-syntax': ['error',
        { selector: "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]", message: 'Setting HTML directly can run code from user text. Use JSX or textContent.' },
        { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'Setting HTML directly can run code from user text. Use JSX or textContent.' },
        { selector: "CallExpression[callee.object.name='document'][callee.property.name=/^write/], CallExpression[callee.object.property.name='document'][callee.property.name=/^write/]", message: 'document.write can run code from user text. Escape every value first.' },
      ],
    },
  },
  // worker/ runs on Cloudflare Workers (web-standard globals); its tests run
  // in Node.
  {
    files: ['worker/**/*.js'],
    languageOptions: {
      globals: { ...globals.serviceworker, ...globals.node },
    },
  },
  {
    files: ['public/push-sw.js'],
    languageOptions: {
      globals: globals.serviceworker,
    },
  },
])
