// ==========================================
// 1. ZONE — 8 vertices
// Bounding box:
// x: [-0.1, 0.8]
// y: [-0.3, 0.8]
// ==========================================

export const zoneVertices = new Float32Array([
    // x,      y
    -0.10,    0.10,
     0.05,   -0.20,
     0.40,   -0.30,
     0.72,   -0.12,
     0.80,    0.30,
     0.65,    0.65,
     0.35,    0.80,
     0.02,    0.55,
]);

export const zoneIndices = new Uint16Array([
    0, 1, 2,
    0, 2, 3,
    0, 3, 4,
    0, 4, 5,
    0, 5, 6,
    0, 6, 7,
]);


// ==========================================
// 2. TWO HEXAGONS — 12 vertices
// Bounding box:
// x: [-0.75, 0.75]
// y: [-0.75, 0.75]
// ==========================================

// Two hexagons, centered diagonally:
// Top-left:  (-0.28,  0.28)
// Bottom-right: (0.28, -0.28)

export const hexagonVertices = new Float32Array([
    // Hexagon 1 — center (-0.28, 0.28)
    -0.28,  0.48,
    -0.107, 0.38,
    -0.107, 0.18,
    -0.28,  0.08,
    -0.453, 0.18,
    -0.453, 0.38,

    // Hexagon 2 — center (0.28, -0.28)
     0.28, -0.08,
     0.453, -0.18,
     0.453, -0.38,
     0.28,  -0.48,
     0.107, -0.38,
     0.107, -0.18,
]);

export const hexagonIndices = new Uint16Array([
    // Hexagon 1
    0, 1, 2,
    0, 2, 3,
    0, 3, 4,
    0, 4, 5,

    // Hexagon 2
    6, 7, 8,
    6, 8, 9,
    6, 9, 10,
    6, 10, 11,
]);
