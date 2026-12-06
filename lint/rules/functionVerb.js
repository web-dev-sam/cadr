import { splitName, verbs } from '../words.ts'
// `cadr/function-verb`: a function's name says what it does. Object literal methods are left
// alone: the API they are handed to chooses their names.
import { isFunctionValue } from './names.js'

export const functionVerb = {
  meta: { type: 'suggestion' },
  create: context => {
    const checkVerb = (node, name) => {
      const [first] = splitName(name)
      if (first === undefined || verbs.has(first)) return
      context.report({
        node,
        message: `the function "${name}" should start with a verb (load, save, is ...); verbs live in lint/words.json`,
      })
    }
    return {
      FunctionDeclaration: node => {
        if (node.id) checkVerb(node.id, node.id.name)
      },
      VariableDeclarator: node => {
        if (node.id.type === 'Identifier' && isFunctionValue(node.init)) {
          checkVerb(node.id, node.id.name)
        }
      },
      MethodDefinition: node => {
        if (
          node.kind === 'method' &&
          !node.computed &&
          (node.key.type === 'Identifier' ||
            node.key.type === 'PrivateIdentifier')
        ) {
          checkVerb(node.key, node.key.name)
        }
      },
    }
  },
}
