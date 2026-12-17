import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(js.configs.recommended, ...ts.configs.recommended, {
  rules: { 'no-empty': ['error', { allowEmptyCatch: true }], 'no-control-regex': 'off' },
})
