export type Outcome =
  | { ok: true; value: number }
  | { ok: false; reason: string }

export type Context = {
  values: ReadonlyMap<string, number>
  read?: (layer: string, field: string) => Outcome
  /** What text starting with +, * or / works on; without it, such text is read as it stands. */
  current?: number
  /** What `50%` is half of; without it, `%` is refused. */
  percentOf?: number
}

type Reader = {
  tokens: string[]
  at: number
  percentOf: number | undefined
  values: ReadonlyMap<string, number>
}

const tokenPattern =
  /\$[A-Za-z]\w*|[A-Za-z]\w*\.[A-Za-z]\w*|mm|°|[A-Za-z_]\w*|\d*\.?\d+|[-+*/()%]|\s+|./g
const namePattern = /\$[A-Za-z]\w*/g
const layerNamePattern = /(?<![\w$.])[A-Za-z]\w*(?=\.[A-Za-z])/g

const splitTokens = (text: string) =>
  (text.replace(/,/g, '.').match(tokenPattern) ?? []).filter(
    token => token !== 'mm' && token !== '°' && token.trim() !== '',
  )

const isNumber = (token: string | undefined) =>
  token !== undefined && /^[\d.]/.test(token)

const readNext = (reader: Reader) => reader.tokens[reader.at]

const isReference = (token: string | undefined) =>
  token !== undefined && /^[A-Za-z]\w*\.[A-Za-z]/.test(token)

const splitReference = (token: string) => {
  const [layer = '', field = ''] = token.split('.')
  return { layer, field }
}

const parseOperand = (reader: Reader): number => {
  const token = readNext(reader)
  reader.at += 1
  if (token === '(') {
    const value = parseSum(reader)
    if (readNext(reader) !== ')') return Number.NaN
    reader.at += 1
    return value
  }
  if (token?.startsWith('$') || isReference(token))
    return reader.values.get(token ?? '') ?? Number.NaN
  return isNumber(token) ? Number(token) : Number.NaN
}

const parseFactor = (reader: Reader): number => {
  const token = readNext(reader)
  if (token === '-' || token === '+') {
    reader.at += 1
    const value = parseFactor(reader)
    return token === '-' ? -value : value
  }
  let value = parseOperand(reader)
  while (readNext(reader) === '%') {
    reader.at += 1
    value =
      reader.percentOf === undefined
        ? Number.NaN
        : (value * reader.percentOf) / 100
  }
  return value
}

const parseProduct = (reader: Reader): number => {
  let value = parseFactor(reader)
  for (
    let token = readNext(reader);
    token === '*' || token === '/';
    token = readNext(reader)
  ) {
    reader.at += 1
    const right = parseFactor(reader)
    value = token === '*' ? value * right : value / right
  }
  return value
}

const parseSum = (reader: Reader): number => {
  let value = parseProduct(reader)
  for (
    let token = readNext(reader);
    token === '+' || token === '-';
    token = readNext(reader)
  ) {
    reader.at += 1
    const right = parseProduct(reader)
    value = token === '+' ? value + right : value - right
  }
  return value
}

const rejectWith = (reason: string): Outcome => ({ ok: false, reason })

const isRelative = (tokens: string[]) => /^[+*/]$/.test(tokens[0] ?? '')

/** Arithmetic typed into a field: + - * / and brackets, `$name` for a variable, `Name.field` for a layer's
 * field, units and spaces ignored. Starting with +, * or / works on `current`, so `+10` moves ten further. */
export const evaluateExpression = (text: string, context: Context): Outcome => {
  let tokens = splitTokens(text)
  if (tokens.length === 0) return rejectWith('Type a number or a formula')
  const word = tokens.find(token => /^[A-Za-z_]\w*$/.test(token))
  if (word !== undefined)
    return rejectWith(`Write a variable as $${word}, a layer as ${word}.x`)
  const unknown = tokens.find(
    token => token.startsWith('$') && !context.values.has(token.slice(1)),
  )
  if (unknown !== undefined)
    return rejectWith(`There is no variable ${unknown}`)
  const values = new Map(
    [...context.values].map(([name, value]) => [`$${name}`, value]),
  )
  for (const token of tokens.filter(isReference)) {
    const { layer, field } = splitReference(token)
    const outcome =
      context.read?.(layer, field) ?? rejectWith(`There is no layer ${layer}`)
    if (!outcome.ok) return outcome
    values.set(token, outcome.value)
  }
  if (tokens.includes('%') && context.percentOf === undefined)
    return rejectWith('This field has no size to take % of')
  if (isRelative(tokens) && context.current !== undefined)
    tokens = [...splitTokens(context.current.toFixed(6)), ...tokens]
  const reader: Reader = { tokens, at: 0, percentOf: context.percentOf, values }
  const value = parseSum(reader)
  if (reader.at !== tokens.length || Number.isNaN(value))
    return rejectWith('Not a number or a formula')
  if (!Number.isFinite(value)) return rejectWith('Divides by zero')
  return { ok: true, value }
}

/** Whether typed text is kept: not a plain number, and not worked out once from the current value (`+10`, `*2`, `50%`). */
export const isFormula = (text: string) => {
  const tokens = splitTokens(text)
  const [first] = tokens
  const isPlain =
    isNumber(tokens.at(-1)) &&
    (tokens.length === 1 || (tokens.length === 2 && first === '-'))
  return (
    tokens.length > 0 &&
    !isPlain &&
    !isRelative(tokens) &&
    !tokens.includes('%')
  )
}

export const listNames = (text: string) => [
  ...new Set(text.match(namePattern)?.map(token => token.slice(1))),
]

export const renameInFormula = (text: string, name: string, newName: string) =>
  text.replace(namePattern, token =>
    token === `$${name}` ? `$${newName}` : token,
  )

export const listReferences = (text: string) =>
  [...new Set(splitTokens(text).filter(isReference))].map(splitReference)

export const renameReferences = (
  text: string,
  names: ReadonlyMap<string, string>,
) => text.replace(layerNamePattern, name => names.get(name) ?? name)
