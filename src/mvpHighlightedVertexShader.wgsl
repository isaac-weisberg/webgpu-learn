struct VertexInput {
    @builtin(vertex_index) vertexIndex: u32,
    @builtin(instance_index) instanceIndex: u32,
};

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
};


@group(0) @binding(0) var<uniform> vpTransform: mat4x4<f32>;
@group(0) @binding(1) var<storage, read> pointsToDraw: array<vec3<f32>>;
@group(0) @binding(2) var<uniform> resolution: vec2<f32>;

const ndcQuadVertices = array(
    vec2f(-1, -1),
    vec2f( 1, -1),
    vec2f(-1,  1),
    vec2f(-1,  1),
    vec2f( 1, -1),
    vec2f( 1,  1),
);

@vertex
fn vertexMain(in: VertexInput) -> VertexOutput {
    let pointWorldPosition = pointsToDraw[in.instanceIndex];
    let pointClipPosition = vpTransform * vec4(pointWorldPosition, 1);
    if (pointClipPosition.w <= 0.0) {
        return VertexOutput(vec4<f32>(2.0, 2.0, 2.0, 1.0));
    }
    let pointNDCPosition = vec2(pointClipPosition.x / pointClipPosition.w, pointClipPosition.y / pointClipPosition.w);
    let ndcVertexOffset = ndcQuadVertices[in.vertexIndex];

    let ndcVertex = pointNDCPosition + ndcVertexOffset * 4 / resolution;

    let vertex = vec4f(ndcVertex, 0, 1);

    let out = VertexOutput(vertex);

    return out;
}

@fragment
fn fragmentMain(in: VertexOutput) -> @location(0) vec4f {
    return vec4(1, 0, 0, 1);
}
