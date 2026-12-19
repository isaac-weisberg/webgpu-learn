struct VertexInput {
    @location(0) position: vec2<f32>,
    @location(1) uv: vec2<f32>,
};

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vertexMain(in: VertexInput) -> VertexOutput {
    var out: VertexOutput;
    out.position = vec4(in.position, 0, 1);
    out.uv = in.uv;
    return out;
}

struct Params {
  color: vec4f,
}

@group(0) @binding(0) var<uniform> params: Params;      
@group(0) @binding(1) var anSampler: sampler;
@group(0) @binding(2) var anTexture: texture_2d<f32>;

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