// `cadr/no-hand-rolled-request-counter`: request numbers come from src/kernel/latestRequest.ts.
import { readName } from './names.js'

/** Names a request number goes by: `lastSaveRequest`, `generation`. */
const requestNumber = /(request|generation)$/i

const isOne = node => node.type === 'Literal' && node.value === 1

const isRequestNumber = node => requestNumber.test(readName(node) ?? '')

const counterMessage =
  'A hand-written request counter: use `createRequestNumber` and `isLatest` from src/kernel/latestRequest.ts.'

export const noHandRolledRequestCounter = {
  meta: { type: 'problem' },
  create: context => ({
    BinaryExpression: node => {
      if (
        node.operator === '+' &&
        ((isOne(node.right) && isRequestNumber(node.left)) ||
          (isOne(node.left) && isRequestNumber(node.right)))
      ) {
        context.report({ node, message: counterMessage })
      }
    },
    AssignmentExpression: node => {
      if (node.operator === '+=' && isRequestNumber(node.left)) {
        context.report({ node, message: counterMessage })
      }
    },
    UpdateExpression: node => {
      if (isRequestNumber(node.argument)) {
        context.report({ node, message: counterMessage })
      }
    },
    CallExpression: node => {
      const [first] = node.arguments
      if (
        readName(node.callee) === 'increment' &&
        first !== undefined &&
        isRequestNumber(first)
      ) {
        context.report({ node, message: counterMessage })
      }
    },
  }),
}
