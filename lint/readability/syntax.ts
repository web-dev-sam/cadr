import { Lang, parse } from '@ast-grep/napi'
import type { SgNode } from '@ast-grep/napi'

import type { Range } from './comments.ts'

export const parseCode = (
  language: Lang.TypeScript | Lang.Css,
  text: string,
): SgNode => parse(language, text).root()

// TypeScript and CSS both name the node `comment`.
export const findCommentRanges = (node: SgNode, offset = 0): Range[] =>
  String(node.kind()).endsWith('comment')
    ? [
        {
          start: offset + node.range().start.index,
          end: offset + node.range().end.index,
        },
      ]
    : node.children().flatMap(child => findCommentRanges(child, offset))
