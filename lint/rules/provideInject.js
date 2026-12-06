// `cadr/no-provide-inject`: dependencies show in props, events and imports.
import { readKeyName, readName } from './names.js'

/** Imports that hide a dependency from a component's props: Vue's own, and the helpers built on it. */
const injectionImports = {
  vue: new Set(['provide', 'inject']),
  '@vueuse/core': new Set([
    'createInjectionState',
    'provideLocal',
    'injectLocal',
  ]),
  'reka-ui': new Set(['createContext']),
}

/** Calls that set up the Options API's `provide`/`inject`. */
const componentDefinitions = new Set(['defineComponent', 'defineOptions'])

const describeInjection = name =>
  `\`${name}\` hides a dependency from the component's props. Pass it down as a prop, send it up as an event, or share it through a composable or store a module imports explicitly.`

export const noProvideInject = {
  meta: { type: 'problem' },
  create: context => ({
    ImportDeclaration: node => {
      const banned = injectionImports[node.source.value]
      if (banned === undefined) return
      for (const specifier of node.specifiers) {
        const name =
          specifier.type === 'ImportSpecifier'
            ? readKeyName(specifier.imported, false)
            : undefined
        if (name !== undefined && banned.has(name)) {
          context.report({ node: specifier, message: describeInjection(name) })
        }
      }
    },
    CallExpression: node => {
      // `app.provide(...)`, `vm.inject(...)`.
      if (node.callee.type === 'MemberExpression') {
        const name = readKeyName(node.callee.property, node.callee.computed)
        if (name === 'provide' || name === 'inject') {
          context.report({ node, message: describeInjection(name) })
        }
        return
      }
      // `defineComponent({ provide, inject })`, `defineOptions({ inject: [...] })`.
      const [options] = node.arguments
      if (
        !componentDefinitions.has(readName(node.callee) ?? '') ||
        options?.type !== 'ObjectExpression'
      ) {
        return
      }
      for (const property of options.properties) {
        const name =
          property.type === 'Property'
            ? readKeyName(property.key, property.computed)
            : undefined
        if (name === 'provide' || name === 'inject') {
          context.report({ node: property, message: describeInjection(name) })
        }
      }
    },
  }),
}
