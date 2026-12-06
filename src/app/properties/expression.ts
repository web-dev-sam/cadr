type Reader = { tokens: string[]; at: number; percentOf: number | undefined }

const readNext = (reader: Reader) => reader.tokens[reader.at]

const parseOperand = (reader: Reader): number => {
  const token = readNext(reader)
  reader.at += 1
  if (token === '(') {
    const value = parseSum(reader)
    if (readNext(reader) !== ')') return Number.NaN
    reader.at += 1
    return value
  }
  return token !== undefined && /^[\d.]/.test(token)
    ? Number(token)
    : Number.NaN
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

/**
 * Arithmetic typed into a number field: + - * / and brackets, units and spaces ignored. Starting with
 * +, * or / works on the current value, so `+10` moves ten further and `/2` halves. `50%` is half of
 * `percentOf`, the size the field is about; a field without one refuses `%`.
 */
export const evaluateExpression = (
  text: string,
  current: number,
  percentOf?: number,
) => {
  const source = text.replace(/,/g, '.').replace(/mm|°|\s/g, '')
  if (source === '') return undefined
  const expression = /^[+*/]/.test(source) ? `${current}${source}` : source
  const tokens = expression.match(/\d*\.?\d+|[-+*/()%]|./g) ?? []
  const reader = { tokens, at: 0, percentOf }
  const value = parseSum(reader)
  return reader.at === tokens.length && Number.isFinite(value)
    ? value
    : undefined
}
