import type { Command } from '../../document/commands'
import type { Outcome } from '../../document/formulas/expression'
import { findLinked, shapeKinds } from '../../document/shapes/kinds'
import type { FormulaField, ShapeLayer } from '../../document/types'
import type { AxisGuide } from '../../viewport/moveTool'

export type Field = {
  label: string
  name: string
  value: number
  unit: 'mm' | '°' | undefined
  /** The axis the viewport draws while the field is hovered. */
  guide: AxisGuide | undefined
  /** What `50%` typed into the field is half of: the size along the field's axis. */
  percentOf: number | undefined
  /** The command that sets this field to `value`; the same one previews and keeps it. */
  createCommand: (value: number) => Command
  formula: string | undefined
  createFormulaCommand: ((text: string) => Command) | undefined
  checkFormula: ((text: string) => Outcome) | undefined
}
type Kept = (
  field: FormulaField,
) => Pick<Field, 'formula' | 'createFormulaCommand' | 'checkFormula'>

export const listShapeFields = (shape: ShapeLayer, readKept: Kept) => {
  const { id, primitive, size, detail, edgeRadius } = shape
  const kind = shapeKinds[primitive]
  const sizes = kind.sizes.map(
    ({ label, name, field, axis, share }): Field => ({
      label,
      name,
      value: size[axis] * share,
      unit: 'mm',
      guide:
        findLinked(primitive, axis).length === 3
          ? undefined
          : { axis, isAlongShape: true },
      percentOf: size[axis] * share,
      createCommand: value => ({
        type: 'setSize',
        payload: { id, axis, value: value / share },
      }),
      ...readKept(field),
    }),
  )
  const details = (kind.detail === undefined ? [] : [kind.detail]).map(
    ({ label, name, field, share, unit }): Field => ({
      label,
      name,
      value: detail * share,
      unit,
      guide: undefined,
      percentOf: detail * share,
      createCommand: value => ({
        type: 'setDetail',
        payload: { id, value: value / share },
      }),
      ...readKept(field),
    }),
  )
  const edges: Field[] =
    kind.measureEdgeLimit === undefined
      ? []
      : [
          {
            label: 'R',
            name: 'Edge radius',
            value: edgeRadius,
            unit: 'mm',
            guide: undefined,
            percentOf: undefined,
            createCommand: radius => ({
              type: 'setEdgeRadius',
              payload: { id, radius },
            }),
            ...readKept('edgeRadius'),
          },
        ]
  return { sizes: [...sizes, ...details], edges }
}
