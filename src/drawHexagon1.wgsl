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

@fragment
fn fragmentMain(in: VertexOutput) -> @location(0) vec4f {
    return vec4(in.uv, params.color[2], params.color[3]);
}