/** A finding about a whole file or folder has line 0 and prints without one. */
export type Finding = { path: string; line: number; message: string }

export const printFindings = (findings: Finding[]): void => {
  if (findings.length === 0) return
  findings.sort((left, right) =>
    left.path === right.path
      ? left.line - right.line
      : left.path < right.path
        ? -1
        : 1,
  )
  for (const { path, line, message } of findings) {
    console.error(
      line > 0 ? `${path}:${line}: ${message}` : `${path}: ${message}`,
    )
  }
  console.error(`\n${findings.length} readability finding(s).`)
  process.exitCode = 1
}
