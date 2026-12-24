struct VertexInput {
    @location(0) position: vec2<f32>,
    @location(1) uv: vec2<f32>,
    @builtin(instance_index) instance_id: u32,
};

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@group(0) @binding(0) var<uniform> globalTransform: mat4x4<f32>;
@group(0) @binding(1) var<storage, read> instanceTranforms: array<mat4x4<f32>>;
@group(0) @binding(2) var<uniform> vpTransform: mat4x4<f32>;

@vertex
fn vertexMain(in: VertexInput) -> VertexOutput {
    var out: VertexOutput;
    var _3dPosition = vec4(in.position, 0, 1);
    var instanceTransform = instanceTranforms[in.instance_id];
    out.position = vpTransform * globalTransform * instanceTransform * _3dPosition;
    out.uv = in.uv;
    return out;
}

struct FragmentParams {
    color: vec4f,
}

@group(1) @binding(0) var<uniform> params: FragmentParams;
@group(1) @binding(1) var anSampler: sampler;
@group(1) @binding(2) var anTexture: texture_2d<f32>;

@fragment
fn fragmentMain(in: VertexOutput) -> @location(0) vec4f {
    var sample = textureSample(anTexture, anSampler, in.uv);

    return vec4(
        average(sample[0], params.color[0]), 
        average(sample[1], params.color[1]),
        average(sample[2], params.color[2]),
        average(sample[3], params.color[3]),
    );
}

fn average(c1: f32, c2: f32) -> f32 {
    return (c1 + c2) * 0.5;
}