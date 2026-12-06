// `cadr/script-setup-order`: every `<script setup>` reads in the same order, so a reader knows where
// to look. A statement may come later than its group when it uses a name a later group declared
// before it: `const query = ref(''); const results = useSearch(query)`.
import {
  collectBindings,
  isFunctionValue,
  readCalleeName,
  unwrapValue,
} from './names.js'

const groupNames = [
  'imports',
  'types and constants',
  'macros',
  'composables',
  'refs',
  'computed',
  'watches',
  'lifecycle hooks',
  'functions',
]
const [
  imports,
  typesAndConstants,
  macros,
  composables,
  refs,
  computed,
  watches,
  hooks,
  functions,
] = groupNames.keys()

const macroNames = new Set([
  'defineProps',
  'defineEmits',
  'defineModel',
  'defineSlots',
  'defineOptions',
  'defineExpose',
  'withDefaults',
])
const refNames = new Set([
  'ref',
  'shallowRef',
  'reactive',
  'shallowReactive',
  'customRef',
  'toRef',
  'toRefs',
  'readonly',
  'useTemplateRef',
])
const hookNames = new Set([
  'onMounted',
  'onBeforeMount',
  'onUpdated',
  'onBeforeUpdate',
  'onUnmounted',
  'onBeforeUnmount',
  'onActivated',
  'onDeactivated',
  'onErrorCaptured',
  'onRenderTracked',
  'onRenderTriggered',
  'onServerPrefetch',
])
const typeDeclarations = new Set([
  'TSTypeAliasDeclaration',
  'TSInterfaceDeclaration',
  'TSEnumDeclaration',
])

const findCallGroup = name => {
  if (name === undefined) return undefined
  if (macroNames.has(name)) return macros
  if (refNames.has(name)) return refs
  if (name === 'computed') return computed
  if (/^watch($|[A-Z])/.test(name)) return watches
  if (hookNames.has(name)) return hooks
  if (/^use[A-Z]/.test(name)) return composables
  return undefined
}

const findVariableGroup = declaration => {
  const [first] = declaration.declarations
  if (!first?.init || isFunctionValue(unwrapValue(first.init))) return undefined
  const group = findCallGroup(readCalleeName(first.init))
  if (group !== undefined) return group
  return declaration.kind === 'const' ? typesAndConstants : undefined
}

/** The group a top-level statement belongs to; `undefined` when it fits none. */
const findGroup = statement => {
  const declaration =
    statement.type === 'ExportNamedDeclaration'
      ? statement.declaration
      : statement
  if (declaration === null) return undefined
  if (declaration.type === 'ImportDeclaration') return imports
  if (typeDeclarations.has(declaration.type)) return typesAndConstants
  if (declaration.type === 'FunctionDeclaration') return functions
  if (declaration.type === 'ExpressionStatement') {
    return findCallGroup(readCalleeName(declaration.expression))
  }
  if (declaration.type === 'VariableDeclaration')
    return findVariableGroup(declaration)
  return undefined
}

const listDeclaredNames = statement =>
  statement.type === 'VariableDeclaration'
    ? statement.declarations.flatMap(declarator =>
        collectBindings(declarator.id).map(binding => binding.name),
      )
    : []

const findTopStatement = node => {
  let statement = node
  while (statement.parent && statement.parent.type !== 'Program') {
    statement = statement.parent
  }
  return statement
}

const describeOrder = (group, followed) =>
  `${groupNames[group]} goes before ${groupNames[followed]}: order is ${groupNames.join(', ')}`

export const scriptSetupOrder = {
  meta: { type: 'suggestion' },
  create: context => {
    if (!context.filename.endsWith('.vue')) return {}
    const usedNames = new Map()
    const reportArrowFunctions = statement => {
      if (statement.type !== 'VariableDeclaration') return
      for (const declarator of statement.declarations) {
        if (
          declarator.id.type === 'Identifier' &&
          isFunctionValue(declarator.init)
        ) {
          context.report({
            node: declarator,
            message: `write "${declarator.id.name}" as a function declaration at the end of the script`,
          })
        }
      }
    }
    return {
      Identifier: node => {
        const statement = findTopStatement(node)
        const names = usedNames.get(statement) ?? new Set()
        names.add(node.name)
        usedNames.set(statement, names)
      },
      'Program:exit': program => {
        let latest = imports
        const declarations = []
        for (const statement of program.body) {
          reportArrowFunctions(statement)
          const group = findGroup(statement)
          if (group === undefined) continue
          const used = usedNames.get(statement) ?? new Set()
          const needsLater = declarations.some(
            declared =>
              declared.group > group &&
              declared.names.some(name => used.has(name)),
          )
          if (group < latest && !needsLater) {
            context.report({
              node: statement,
              message: describeOrder(group, latest),
            })
          }
          latest = Math.max(latest, group)
          declarations.push({ group, names: listDeclaredNames(statement) })
        }
      },
    }
  },
}
