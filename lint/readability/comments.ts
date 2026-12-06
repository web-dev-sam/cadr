import { findBannedInComment } from '../words.ts'
import type { Finding } from './report.ts'

/** Offsets into a file's text, `end` exclusive. */
export type Range = { start: number; end: number }

const findLineStarts = (text: string): number[] => {
  const starts = [0]
  for (let offset = 0; offset < text.length; offset++) {
    if (text[offset] === '\n') starts.push(offset + 1)
  }
  return starts
}

/** The 1-based line holding `offset`. */
const findLine = (starts: number[], offset: number): number => {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle]! <= offset) low = middle
    else high = middle - 1
  }
  return low + 1
}

/** What a comment says on one line, its `//`, `/*`, `*`, `*\/`, `<!--` and `-->` left out. */
const stripCommentSyntax = (piece: string): string =>
  piece
    .replace(/(?:\*+\/|-->)\s*$/, '')
    .replace(/^\s*(?:\/\/+!?|\/\*+!?|<!--|\*+)/, '')
    .trim()

const budgetPerHundred = 5

/** The comment budget, then banned words in comment text, for one file. */
export const checkComments = (
  path: string,
  text: string,
  comments: Range[],
): Finding[] => {
  const findings: Finding[] = []
  const starts = findLineStarts(text)
  const findLineEnd = (line: number): number =>
    line < starts.length ? starts[line]! - 1 : text.length
  const inComment = new Uint8Array(text.length)
  const commentLines = new Set<number>()
  for (const { start, end } of comments) {
    inComment.fill(1, start, end)
    const last = findLine(starts, Math.max(start, end - 1))
    for (let line = findLine(starts, start); line <= last; line++) {
      const piece = text.slice(
        Math.max(start, starts[line - 1]!),
        Math.min(end, findLineEnd(line)),
      )
      const said = stripCommentSyntax(piece)
      if (said === '') continue
      commentLines.add(line)
      for (const { word, hint } of findBannedInComment(said)) {
        findings.push({
          path,
          line,
          message: `"${word}" in a comment; ${hint}`,
        })
      }
    }
  }
  let codeLines = 0
  for (let line = 1; line <= starts.length; line++) {
    for (let offset = starts[line - 1]!; offset < findLineEnd(line); offset++) {
      if (inComment[offset] === 0 && !/\s/.test(text[offset]!)) {
        codeLines++
        break
      }
    }
  }
  const budget = Math.floor((codeLines * budgetPerHundred) / 100)
  if (commentLines.size > budget) {
    findings.push({
      path,
      line: 0,
      message: `${commentLines.size} comment lines for ${codeLines} lines of code; the budget is ${budget} (${budgetPerHundred} per 100): name things so the comment is not needed, keep only why-comments`,
    })
  }
  return findings
}
