// cadr's own lint rules, for review findings no stock rule catches, one module each in rules/.
// Loaded by .oxlintrc.json; oxlint runs them on `.ts` files and on the `<script>` blocks of `.vue` files.
import { functionVerb } from './rules/functionVerb.js'
import { nameWords } from './rules/nameWords.js'
import { noProvideInject } from './rules/provideInject.js'
import { noHandRolledRequestCounter } from './rules/requestCounter.js'
import { scriptSetupOrder } from './rules/scriptSetupOrder.js'
import { templateRefName } from './rules/templateRefName.js'

export default {
  meta: { name: 'cadr' },
  rules: {
    'function-verb': functionVerb,
    'name-words': nameWords,
    'no-hand-rolled-request-counter': noHandRolledRequestCounter,
    'no-provide-inject': noProvideInject,
    'script-setup-order': scriptSetupOrder,
    'template-ref-name': templateRefName,
  },
}
