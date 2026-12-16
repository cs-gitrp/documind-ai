import type { VisualAnswer } from '@/lib/types'

type Scene = Extract<VisualAnswer, { kind: 'diagram' }>

/** Mermaid for a diagram: a mind map as Mermaid's mindmap, everything else as a flowchart with one subgraph per group. */
export function sceneMermaid(v: Scene): string {
  const q = (s: string) => `"${s.replace(/"/g, "'")}"`
  if (v.layout === 'mindmap' || v.layout === 'tree') {
    const clean = (s: string) => s.replace(/[()[\]{}]/g, ' ')
    return ['mindmap', `  root((${clean(v.title)}))`, ...v.groups.flatMap((g) => [`    ${clean(g.title)}`, ...g.boxes.map((b) => `      ${clean(b.title)}`)])].join('\n')
  }
  return [
    `flowchart ${v.layout === 'columns' ? 'LR' : 'TD'}`,
    ...v.groups.flatMap((g) => [
      `  subgraph ${g.id}[${q(g.title)}]`,
      ...g.boxes.map((b) => `    ${b.id}[${q(b.detail ? `${b.title}<br/><small>${b.detail}</small>` : b.title)}]`),
      '  end',
    ]),
    ...v.links.map((l) => `  ${l.from} -->${l.label ? `|${q(l.label)}|` : ''} ${l.to}`),
  ].join('\n')
}

/** A box's place on screen, relative to the diagram (measured from the drawn scene). */
export type SceneRect = { x: number; y: number; w: number; h: number }

const FILLS = ['#ede9fe', '#dcfce7', '#fef3c7', '#fee2e2', '#dbeafe', '#fce7f3']
const STROKES = ['#7c3aed', '#16a34a', '#d97706', '#dc2626', '#2563eb', '#db2777']

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The diagram as a draw.io file (uncompressed mxGraph XML), laid out as drawn: groups as containers holding their
 * boxes (layers, columns) or as nodes of the hierarchy (tree, mind map), each box with its citation numbers, and the
 * links with their labels. Opens in draw.io / diagrams.net to keep editing.
 */
export function sceneDrawio(v: Scene, rects: Record<string, SceneRect>): string {
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
  const id = (s: string) => `dm-${s.replace(/[^\w-]/g, '_')}`
  const hierarchy = v.layout === 'tree' || v.layout === 'mindmap'
  const geo = (r: SceneRect | undefined, parent?: SceneRect) =>
    r ? `<mxGeometry x="${Math.round(r.x - (parent?.x ?? 0))}" y="${Math.round(r.y - (parent?.y ?? 0))}" width="${Math.round(r.w)}" height="${Math.round(r.h)}" as="geometry"/>` : '<mxGeometry width="160" height="60" as="geometry"/>'
  const cites = (c: number[]) => (c.length ? ` [${c.join(', ')}]` : '')
  if (hierarchy && rects.root) {
    cells.push(`<mxCell id="${id('root')}" value="${xml(v.title)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1c1917;fontColor=#ffffff;strokeColor=none;fontStyle=1;" vertex="1" parent="1">${geo(rects.root)}</mxCell>`)
  }
  v.groups.forEach((g, i) => {
    const fill = FILLS[i % FILLS.length]
    const stroke = STROKES[i % STROKES.length]
    const gr = rects[g.id]
    if (hierarchy) {
      cells.push(`<mxCell id="${id(g.id)}" value="${xml(g.title)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};fontStyle=1;" vertex="1" parent="1">${geo(gr)}</mxCell>`)
      if (rects.root) cells.push(`<mxCell id="${id(`e-root-${g.id}`)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;endArrow=none;" edge="1" parent="1" source="${id('root')}" target="${id(g.id)}"><mxGeometry relative="1" as="geometry"/></mxCell>`)
    } else {
      cells.push(`<mxCell id="${id(g.id)}" value="${xml(g.title)}" style="swimlane;startSize=26;rounded=1;html=1;fillColor=${fill};strokeColor=${stroke};swimlaneFillColor=${fill};fontStyle=1;" vertex="1" parent="1">${geo(gr)}</mxCell>`)
    }
    for (const b of g.boxes) {
      const label = `<b>${xml(b.title)}</b>${b.detail ? `<br><font color="#57534e">${xml(b.detail)}</font>` : ''}<br><font color="#a16207" style="font-size:10px">${xml(cites(b.cites).trim())}</font>`
      const parent = hierarchy ? '1' : id(g.id)
      cells.push(`<mxCell id="${id(b.id)}" value="${xml(label)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=${stroke};" vertex="1" parent="${parent}">${geo(rects[b.id], hierarchy ? undefined : gr)}</mxCell>`)
      if (hierarchy) cells.push(`<mxCell id="${id(`e-${g.id}-${b.id}`)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;endArrow=none;" edge="1" parent="1" source="${id(g.id)}" target="${id(b.id)}"><mxGeometry relative="1" as="geometry"/></mxCell>`)
    }
  })
  v.links.forEach((l, i) => {
    const label = `${l.label}${cites(l.cites)}`.trim()
    cells.push(`<mxCell id="${id(`link-${i}`)}" value="${xml(label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;${hierarchy ? 'dashed=1;' : ''}" edge="1" parent="1" source="${id(l.from)}" target="${id(l.to)}"><mxGeometry relative="1" as="geometry"/></mxCell>`)
  })
  return `<mxfile host="DocuMind"><diagram name="${xml(v.title)}"><mxGraphModel grid="1" gridSize="10" page="0"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`
}
