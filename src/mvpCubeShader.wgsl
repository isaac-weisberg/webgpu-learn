struct VertexInput {
    @location(0) position: vec3<f32>,
    @location(1) uv: vec2<f32>,
    @builtin(vertex_index) vertexIndex: u32,
    @builtin(instance_index) instance_id: u32,
};

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) @interpolate(flat) layer: u32,
};

@group(0) @binding(0) var<uniform> globalTransform: mat4x4<f32>;
@group(0) @binding(1) var<storage, read> instanceTranforms: array<mat4x4<f32>>;
@group(0) @binding(2) var<uniform> vpTransform: mat4x4<f32>;

@vertex
fn vertexMain(in: VertexInput) -> VertexOutput {
    var out: VertexOutput;
    var _3dPosition = vec4(in.position, 1);
    var instanceTransform = instanceTranforms[in.instance_id];
    out.position = vpTransform * globalTransform * instanceTransform * _3dPosition;
    out.uv = in.uv;
    out.layer = in.vertexIndex / 6;
    return out;
}


@group(1) @binding(0) var anSampler: sampler;
@group(1) @binding(1) var anTexture: texture_2d_array<f32>;

@fragment
fn fragmentMain(in: VertexOutput) -> @location(0) vec4f {
    return textureSample(anTexture, anSampler, in.uv, in.layer);
}
