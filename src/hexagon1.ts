const protrusion = -0.05

// Zone: 8-point shape inside x ∈ [-0.1, 0.8], y ∈ [-0.3, 0.8]
// Vertex 0 is an interior center point; vertices 1-8 are the outline (CCW).
// Triangle fan: 8 triangles.
export const zoneVertices = [
  // center
   0.35,  0.25, 0,
  // outline
   0.50, -0.30, 0,  // bottom (y min)
   0.80, -0.05, 0,  // right  (x max)
   0.70,  0.50, 0,
   0.40,  0.80, 0,  // top    (y max)
   0.00,  0.65, 0.5,
  -0.10,  0.30, 0.5,  // left   (x min)
   0.00, -0.10, 0.5,
   0.20, -0.25, 0.5,
]

export const zoneIndices = [
  0, 1, 2,
  0, 2, 3,
  0, 3, 4,
  0, 4, 5,
  0, 5, 6,
  0, 6, 7,
  0, 7, 8,
  0, 8, 1,
]

// Two regular hexagons, side 0.6, sharing an edge, arranged along the
// bottom-left -> top-right diagonal and centered on the origin.
// Each hexagon: center vertex + 6 outline vertices (triangle fan, 6 triangles).
const SIDE = 0.6;
const CENTER_DIST = Math.sqrt(3) * SIDE;           // distance between centers (2 × apothem)
const OFFSET = (CENTER_DIST / 2) * Math.SQRT1_2;   // per-axis offset of each center at 45°
const centers = [
  [-OFFSET, -OFFSET],  // bottom-left (~ -0.3674, -0.3674)
  [ OFFSET,  OFFSET],  // top-right   (~  0.3674,  0.3674)
];

const verts: number[] = [];
const idx: number[] = [];

centers.forEach(([cx, cy], h) => {
  const base = h * 7;
  verts.push(cx, cy, 0);
  for (let k = 0; k < 6; k++) {
    // Vertices at 15° + 60k so that an edge faces the 45° diagonal
    const a = Math.PI / 12 + k * Math.PI / 3;
    const z = k == 2 || k == 5 ? protrusion : 0
    verts.push(cx + SIDE * Math.cos(a), cy + SIDE * Math.sin(a), z);
  }
  for (let k = 0; k < 6; k++) {
    idx.push(base, base + 1 + k, base + 1 + ((k + 1) % 6));
  }
});

export const hexagonVertices = verts;
export const hexagonIndices = idx;