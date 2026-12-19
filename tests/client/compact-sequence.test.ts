import { expect, it, vi } from 'vitest';

import { layoutFlowDiagram } from '../../client/components/flow-layout.js';

vi.mock('elkjs/lib/elk.bundled.js', () => {
  throw new Error('Loaded general layout engine');
});

const nodes = ['open', 'paused', 'done'].map((id) => ({
  id,
  label: id,
  width: 240,
  height: 80,
}));
const edges = [
  { id: 'pause', source: 'open', target: 'paused', label: 'Pause' },
  { id: 'skip', source: 'open', target: 'done' },
  { id: 'done', source: 'paused', target: 'done', label: 'Complete' },
  { id: 'resolve', source: 'open', target: 'done' },
  {
    id: 'resolved',
    source: 'paused',
    target: 'done',
    label: 'Resolved by the customer',
  },
  {
    id: 'close',
    source: 'paused',
    target: 'done',
    label: 'Automatic: Closed after no reply · Parameters',
  },
];

it('routes a compact execution without loading ELK, keeping separate labels and bypass lanes', async () => {
  const layout = await layoutFlowDiagram({ nodes, edges }, 'DOWN', true);
  expect(layout.edges.map((edge) => edge.id)).toEqual(
    edges.map((edge) => edge.id),
  );
  const middle = layout.nodes[1];
  expect(layout.edges[1].points[2].x).toBeLessThan(middle.x);
  expect(layout.edges[3].points[2].x).toBeGreaterThan(middle.x + middle.width);
  const labels = [2, 4, 5].map((index) => layout.edges[index].labelPosition!.x);
  expect(labels[1] - labels[0]).toBeGreaterThan(250);
  expect(labels[2] - labels[1]).toBeGreaterThan(250);
  for (const edge of layout.edges) {
    expect(edge.points[0].y).toBe(
      layout.nodes.find((n) => n.id === edge.source)!.y + 80,
    );
    expect(edge.points.at(-1)!.y).toBe(
      layout.nodes.find((n) => n.id === edge.target)!.y,
    );
    for (const [index, point] of edge.points.entries()) {
      const prev = edge.points[index - 1];
      if (prev) expect(prev.x === point.x || prev.y === point.y).toBe(true);
    }
  }
});

it('keeps cycles and non-compact diagrams on the general engine', async () => {
  const graph = {
    nodes,
    edges: [...edges, { id: 'resume', source: 'paused', target: 'open' }],
  };
  await expect(layoutFlowDiagram(graph, 'DOWN', true)).rejects.toThrow(
    /mock|layout engine/i,
  );
  await expect(
    layoutFlowDiagram({ nodes, edges }, 'DOWN', false),
  ).rejects.toThrow(/mock|layout engine/i);
});
