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

async function getShaderText(url: URL) {
    const res = await fetch(url)
    return await res.text()
}

const hexagonShaderModule = device.createShaderModule({
    label: 'Zone shader',
    code: await getShaderText(new URL('/drawHexagon1.wgsl', import.meta.url)),
});

const vertexBufferLayout: GPUVertexBufferLayout = {
    arrayStride: 8,
    attributes: [{
        format: "float32x2",
        offset: 0,
        shaderLocation: 0,
    }],
};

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

class Color4 {
    readonly array: Float32Array
    readonly buffer: GPUBuffer

    constructor(device: GPUDevice, vals: number[], usage: GPUBufferUsageFlags) {
        if (vals.length != 4) {
            throw `color vector with ${vals.length} elems`
        }
        this.array = new Float32Array(vals)
        this.buffer = device.createBuffer({
            size: this.array.byteLength,
            usage: usage | GPUBufferUsage.COPY_DST,
        })

        device.queue.writeBuffer(this.buffer, 0, this.array)
    }
}

const hexagonFlatColorForHex = new Color4(device, [0.1, 0.2, 0.9, 1], GPUBufferUsage.UNIFORM)
const hexagonFlatColorForZone = new Color4(device, [0.6, 0.2, 0.2, 1], GPUBufferUsage.UNIFORM)

const hexagonBindGroupForHex = device.createBindGroup({
    label: 'hexagonBindGroup',
    entries: [{
        binding: 0,
        resource: hexagonFlatColorForHex.buffer,
    }],
    layout: hexagonPipeline.getBindGroupLayout(0),
})
const hexagonBindGroupForZone = device.createBindGroup({
    label: 'hexagonBindGroup',
    entries: [{
        binding: 0,
        resource: hexagonFlatColorForZone.buffer,
    }],
    layout: hexagonPipeline.getBindGroupLayout(0),
})

function render() {
    const encoder = device.createCommandEncoder();
    
    const drawZone = encoder.beginRenderPass({
        colorAttachments: [{
            view: context.getCurrentTexture().createView(),
            loadOp: "clear",
            clearValue: { r: 0.3, g: 0.7, b: 0.7, a: 0.5 },
            storeOp: "store",
        }],
    })
    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, zoneVertexBuffer)
    drawZone.setIndexBuffer(zoneIndexBuffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForHex)
    drawZone.drawIndexed(hexagon1.zoneIndices.length)

    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, hexagonVertexBuffer)
    drawZone.setIndexBuffer(hexagonIndexBuffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForZone)
    drawZone.drawIndexed(hexagon1.hexagonIndices.length)

    drawZone.end()

    const commandBuffer = encoder.finish();
    device.queue.submit([commandBuffer]);
}

render()