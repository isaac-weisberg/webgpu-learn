import * as hexagon1 from './hexagon1.js'

export { }
const l = console.log

const canvas = document.getElementById('canvas') as HTMLCanvasElement

const adapter = await navigator.gpu.requestAdapter();

const device = await adapter!.requestDevice();

const context = canvas!.getContext("webgpu")!;
const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

context.configure({
  device: device,
  format: canvasFormat,
});

const zoneVertexBuffer = device.createBuffer({
    label: 'zoneVertexBuffer',
    size: hexagon1.zoneVertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
})

const zoneIndexBuffer = device.createBuffer({
    label: 'zoneIndexBuffer',
    size: hexagon1.zoneIndices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
})

const hexagonVertexBuffer = device.createBuffer({
    label: 'hexagonVertexBuffer',
    size: hexagon1.hexagonVertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
})

const hexagonIndexBuffer = device.createBuffer({
    label: 'zoneIndexBuffer',
    size: hexagon1.hexagonIndices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
})

device.queue.writeBuffer(zoneVertexBuffer, 0, hexagon1.zoneVertices)
device.queue.writeBuffer(zoneIndexBuffer, 0, hexagon1.zoneIndices)
device.queue.writeBuffer(hexagonVertexBuffer, 0, hexagon1.hexagonVertices)
device.queue.writeBuffer(hexagonIndexBuffer, 0, hexagon1.hexagonIndices)

const encoder = device.createCommandEncoder();

const texture = context.getCurrentTexture()

const clear = encoder.beginRenderPass({
  colorAttachments: [{
     view: texture.createView(),
     loadOp: "clear",
     clearValue: { r: 0.3, g: 0.7, b: 0.7, a: 0.5 },
     storeOp: "store",
  }]
});

clear.end();

const zoneShaderModule = device.createShaderModule({
  label: 'Zone shader',
  code: `
    @vertex
    fn vertexMain(@location(0) pos: vec2f) ->
      @builtin(position) vec4f {
      return vec4f(pos, 0, 1);
    }

    @fragment
    fn fragmentMain() -> @location(0) vec4f {
      return vec4f(0.6, 0.2, 0.2, 1);
    }
  `
});
const hexagonShaderModule = device.createShaderModule({
  label: 'Zone shader',
  code: `
    @vertex
    fn vertexMain(@location(0) pos: vec2f) ->
      @builtin(position) vec4f {
      return vec4f(pos, 0, 1);
    }

    @fragment
    fn fragmentMain() -> @location(0) vec4f {
      return vec4f(0.1, 0.2, 0.9, 1);
    }
  `
});

const vertexBufferLayout: GPUVertexBufferLayout = {
  arrayStride: 8,
  attributes: [{
    format: "float32x2",
    offset: 0,
    shaderLocation: 0,
  }],
};

const zonePipeline = device.createRenderPipeline({
  label: "Zone pipeline",
  layout: "auto",
  vertex: {
    module: zoneShaderModule,
    entryPoint: "vertexMain",
    buffers: [vertexBufferLayout]
  },
  fragment: {
    module: zoneShaderModule,
    entryPoint: "fragmentMain",
    targets: [{
      format: canvasFormat
    }]
  }
});

const hexagonPipeline = device.createRenderPipeline({
  label: "Hexagon pipeline",
  layout: "auto",
  vertex: {
    module: hexagonShaderModule,
    entryPoint: "vertexMain",
    buffers: [vertexBufferLayout]
  },
  fragment: {
    module: hexagonShaderModule,
    entryPoint: "fragmentMain",
    targets: [{
      format: canvasFormat
    }]
  }
});

const drawZone = encoder.beginRenderPass({
    colorAttachments: [{
        view: texture.createView(),
        loadOp: "load",
        storeOp: "store",
    }],
})
drawZone.setPipeline(zonePipeline)
drawZone.setVertexBuffer(0, zoneVertexBuffer)
drawZone.setIndexBuffer(zoneIndexBuffer, 'uint16')
drawZone.drawIndexed(hexagon1.zoneIndices.length)
drawZone.end()

const drawScratched = encoder.beginRenderPass({
    colorAttachments: [{
        view: texture.createView(),
        loadOp: "load",
        storeOp: "store",
    }],
})
drawScratched.setPipeline(hexagonPipeline)
drawScratched.setVertexBuffer(0, hexagonVertexBuffer)
drawScratched.setIndexBuffer(hexagonIndexBuffer, 'uint16')
drawScratched.drawIndexed(hexagon1.hexagonIndices.length)
drawScratched.end()

const commandBuffer = encoder.finish();
device.queue.submit([commandBuffer]);