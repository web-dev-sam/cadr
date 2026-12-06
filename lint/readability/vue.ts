import { Lang } from '@ast-grep/napi'
import compilerDom from '@vue/compiler-dom'
import type { RootNode, TemplateChildNode } from '@vue/compiler-dom'
import compilerSfc from '@vue/compiler-sfc'

import type { Range } from './comments.ts'
import { findCommentRanges, parseCode } from './syntax.ts'

const { NodeTypes } = compilerDom

const collectMarkupComments = (
  nodes: (RootNode | TemplateChildNode)[],
  comments: Range[],
): void => {
  for (const node of nodes) {
    if (node.type === NodeTypes.COMMENT) {
      comments.push({ start: node.loc.start.offset, end: node.loc.end.offset })
    } else if (
      node.type === NodeTypes.ROOT ||
      node.type === NodeTypes.ELEMENT
    ) {
      collectMarkupComments(node.children, comments)
    }
  }
}

export const findVueComments = (text: string): Range[] => {
  const { descriptor } = compilerSfc.parse(text, { ignoreEmpty: false })
  const scripts = [descriptor.script, descriptor.scriptSetup].flatMap(block =>
    block === null ? [] : [block],
  )
  const comments: Range[] = [
    ...scripts.flatMap(block =>
      findCommentRanges(
        parseCode(Lang.TypeScript, block.content),
        block.loc.start.offset,
      ),
    ),
    ...descriptor.styles.flatMap(block =>
      findCommentRanges(
        parseCode(Lang.Css, block.content),
        block.loc.start.offset,
      ),
    ),
  ]
  const root = compilerDom.parse(text, { parseMode: 'sfc', comments: true })
  collectMarkupComments([root], comments)
  return comments
}
