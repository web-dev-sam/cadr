import { findBannedInName } from '../words.ts'
// `cadr/name-words`: a name we declare says what the thing is, without the words in ../words.json.
// Object keys, type members and member accesses are left alone: their shapes are defined elsewhere.
import { collectBindings, readKeyName } from './names.js'

export const nameWords = {
  meta: { type: 'suggestion' },
  create: context => {
    const checkName = (node, name) => {
      for (const { word, hint } of findBannedInName(name)) {
        context.report({
          node,
          message: `"${word}" in the name "${name}"; ${hint}`,
        })
      }
    }
    const checkBindings = pattern => {
      for (const binding of collectBindings(pattern)) {
        checkName(binding, binding.name)
      }
    }
    const checkOwnName = node => {
      if (node.id) checkName(node.id, node.id.name)
    }
    const checkFunction = node => {
      checkOwnName(node)
      for (const parameter of node.params) checkBindings(parameter)
    }
    const checkClassMember = node => {
      const name =
        node.key.type === 'PrivateIdentifier'
          ? node.key.name
          : readKeyName(node.key, node.computed)
      if (name !== undefined) checkName(node.key, name)
    }
    return {
      VariableDeclarator: node => checkBindings(node.id),
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      ArrowFunctionExpression: checkFunction,
      TSDeclareFunction: checkFunction,
      ClassDeclaration: checkOwnName,
      ClassExpression: checkOwnName,
      MethodDefinition: checkClassMember,
      PropertyDefinition: checkClassMember,
      AccessorProperty: checkClassMember,
      TSAbstractMethodDefinition: checkClassMember,
      TSAbstractPropertyDefinition: checkClassMember,
      TSTypeAliasDeclaration: checkOwnName,
      TSInterfaceDeclaration: checkOwnName,
      TSEnumDeclaration: checkOwnName,
      CatchClause: node => checkBindings(node.param),
      ImportSpecifier: node => {
        if (readKeyName(node.imported, false) !== node.local.name) {
          checkName(node.local, node.local.name)
        }
      },
    }
  },
}
