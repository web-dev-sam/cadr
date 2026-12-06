// `node lint/readability/index.ts [root]` checks the git repository at `root`, by default this one.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Lang } from '@ast-grep/napi'

import { checkComments } from './comments.ts'
import { checkPathNames, findRoot, listCheckedFiles } from './files.ts'
import { printFindings } from './report.ts'
import type { Finding } from './report.ts'
import { findCommentRanges, parseCode } from './syntax.ts'
import { findVueComments } from './vue.ts'

const root = process.argv[2] ?? findRoot()
const paths = listCheckedFiles(root)
const findings: Finding[] = checkPathNames(paths)

for (const path of paths) {
  const text = readFileSync(join(root, path), 'utf8')
  if (path.endsWith('.vue')) {
    findings.push(...checkComments(path, text, findVueComments(text)))
    continue
  }
  const tree = parseCode(
    path.endsWith('.css') ? Lang.Css : Lang.TypeScript,
    text,
  )
  findings.push(...checkComments(path, text, findCommentRanges(tree)))
}

printFindings(findings)
