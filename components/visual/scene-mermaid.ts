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
