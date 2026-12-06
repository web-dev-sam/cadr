// `cadr/template-ref-name`: a template ref reads as one wherever it is used.
import { readCalleeName } from './names.js'

export const templateRefName = {
  meta: { type: 'suggestion' },
  create: context => ({
    VariableDeclarator: node => {
      if (
        node.id.type === 'Identifier' &&
        !node.id.name.endsWith('Ref') &&
        readCalleeName(node.init) === 'useTemplateRef'
      ) {
        context.report({
          node: node.id,
          message: `the template ref "${node.id.name}" should end with Ref; name the element it holds, then Ref: inputRef, listRef`,
        })
      }
    },
  }),
}
