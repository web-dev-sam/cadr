// What the rules read off syntax: the name a key or call spells, the names a binding declares.

/** The name a property access or destructured key spells, computed string keys included. */
export const readKeyName = (key, isComputed) =>
  !isComputed && key.type === 'Identifier'
    ? key.name
    : key.type === 'Literal' && typeof key.value === 'string'
      ? key.value
      : undefined

/** The name a value goes by; a ref's `.value` goes by the ref's name (`saveRequest.value`). */
export const readName = node => {
  if (node.type === 'Identifier') return node.name
  if (node.type !== 'MemberExpression') return undefined
  const name = readKeyName(node.property, node.computed)
  return name === 'value' ? (readName(node.object) ?? name) : name
}

const typeWrappers = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
])

/** The value under `await` and type assertions: `await load() as Rows` -> `load()`. */
export const unwrapValue = node => {
  if (node?.type === 'AwaitExpression') return unwrapValue(node.argument)
  if (typeWrappers.has(node?.type)) return unwrapValue(node.expression)
  return node
}

/** The name of the function a value calls (`ref<T>()`, `await load()`), if it calls one by name. */
export const readCalleeName = node => {
  const value = unwrapValue(node)
  return value?.type === 'CallExpression' && value.callee.type === 'Identifier'
    ? value.callee.name
    : undefined
}

export const isFunctionValue = node =>
  node?.type === 'ArrowFunctionExpression' ||
  node?.type === 'FunctionExpression'

/** Every identifier a binding declares: `a`, `{ b, c: d }`, `[e, ...f]`, `g = 1`. */
export const collectBindings = (pattern, found = []) => {
  switch (pattern?.type) {
    case 'Identifier':
      found.push(pattern)
      break
    case 'ObjectPattern':
      for (const property of pattern.properties) {
        collectBindings(
          property.type === 'RestElement' ? property.argument : property.value,
          found,
        )
      }
      break
    case 'ArrayPattern':
      for (const element of pattern.elements) collectBindings(element, found)
      break
    case 'RestElement':
      collectBindings(pattern.argument, found)
      break
    case 'AssignmentPattern':
      collectBindings(pattern.left, found)
      break
    case 'TSParameterProperty':
      collectBindings(pattern.parameter, found)
      break
  }
  return found
}
