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

const msaaSamples = 4

const msaaColorBuf = device.createTexture({ 
    size: [canvas.width, canvas.height], 
    format: 'bgra8unorm', 
    sampleCount: msaaSamples, 
    usage: GPUTextureUsage.RENDER_ATTACHMENT 
});

function lazyClipSpaceToUv(item: number, index: number): number {
    // assuming all vertices are in clip space
    // -1 => -1 + 1 = 0; 0 * 0.5 = 0
    // -0.5 => -0.5 + 1 = 0.5; 0.5 * 0.5 = 0.25
    // 0.5 => 0.5 + 1 = 1.5; 1.5 * 0.5 = 0.75
    // 1 => 1 + 1 = 2; 2 * 0.5 = 1 okay seems legit

    const normalizedValue = (item + 1) * 0.5
    // Assuming every second value is Y value
    const isY = index % 2 == 1
    if (isY) {
        return 1 - normalizedValue
    }
    return normalizedValue
}

const hexagonUvs = hexagon1.hexagonVertices.map(lazyClipSpaceToUv)
const zoneUvs = hexagon1.zoneVertices.map(lazyClipSpaceToUv)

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

const zoneUvBuffer = device.createBuffer({
    label: 'zoneUvBuffer',
    size: zoneUvs.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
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
const hexagonUvBuffer = device.createBuffer({
    label: 'hexagonUvBuffer',
    size: hexagonUvs.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
})

device.queue.writeBuffer(zoneVertexBuffer, 0, hexagon1.zoneVertices)
device.queue.writeBuffer(zoneIndexBuffer, 0, hexagon1.zoneIndices)
device.queue.writeBuffer(zoneUvBuffer, 0, zoneUvs)
device.queue.writeBuffer(hexagonVertexBuffer, 0, hexagon1.hexagonVertices)
device.queue.writeBuffer(hexagonIndexBuffer, 0, hexagon1.hexagonIndices)
device.queue.writeBuffer(hexagonUvBuffer, 0, hexagonUvs)

async function loadImage(url: URL) {
    const res = await fetch(url)

    const blob = await res.blob()

    const imageBitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' })

    return imageBitmap
}

const monkeyBitmap = await loadImage(new URL('/res/monkeyTexture.jpg', import.meta.url))

const monkeyTexture = device.createTexture({
    format: 'bgra8unorm',
    size: {
        width: monkeyBitmap.width,
        height: monkeyBitmap.height,
    },
    usage: GPUTextureUsage.COPY_DST 
        | GPUTextureUsage.RENDER_ATTACHMENT
        | GPUTextureUsage.TEXTURE_BINDING 
})

device.queue.copyExternalImageToTexture(
    {source: monkeyBitmap}, 
    {texture: monkeyTexture}, 
    {width: monkeyBitmap.width, height: monkeyBitmap.height}
)

async function getShaderText(url: URL) {
    const res = await fetch(url)
    return await res.text()
}

const hexagonShaderModule = device.createShaderModule({
    label: 'Zone shader',
    code: await getShaderText(new URL('/drawHexagon1.wgsl', import.meta.url)),
});

const vertexBufferLayout: GPUVertexBufferLayout = {
    arrayStride: hexagon1.hexagonVertices.BYTES_PER_ELEMENT * 2, // assuming zoneVertices have this same stride
    attributes: [{
        format: "float32x2",
        offset: 0,
        shaderLocation: 0,
    }],
};

const uvBufferLayout: GPUVertexBufferLayout = {
    arrayStride: hexagonUvs.BYTES_PER_ELEMENT * 2, // assuming zoneUvs have this same stride
    attributes: [{
        format: "float32x2",
        offset: 0,
        shaderLocation: 1,
    }],
};

const hexagonPipeline = device.createRenderPipeline({
    label: "Hexagon pipeline",
    layout: "auto",
    vertex: {
        module: hexagonShaderModule,
        entryPoint: "vertexMain",
        buffers: [vertexBufferLayout, uvBufferLayout]
    },
    fragment: {
        module: hexagonShaderModule,
        entryPoint: "fragmentMain",
        targets: [{
            format: canvasFormat
        }]
    },
    multisample: {
        alphaToCoverageEnabled: true,
        count: msaaSamples,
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

const sampler = device.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
})

const hexagonBindGroupForHex = device.createBindGroup({
    label: 'hexagonBindGroup',
    entries: [
        {
            binding: 0,
            resource: hexagonFlatColorForHex.buffer,
        },
        {
            binding: 1,
            resource: sampler,
        },
        {
            binding: 2,
            resource: monkeyTexture,
        },
    ],
    layout: hexagonPipeline.getBindGroupLayout(0),
})
const hexagonBindGroupForZone = device.createBindGroup({
    label: 'hexagonBindGroup',
    entries: [
        {
            binding: 0,
            resource: hexagonFlatColorForZone.buffer,
        },
        {
            binding: 1,
            resource: sampler,
        },
        {
            binding: 2,
            resource: monkeyTexture,
        },
    ],
    layout: hexagonPipeline.getBindGroupLayout(0),
})

function render() {
    const encoder = device.createCommandEncoder();
    
    const drawZone = encoder.beginRenderPass({
        colorAttachments: [{
            view: msaaColorBuf.createView(),
            loadOp: "clear",
            clearValue: { r: 0.3, g: 0.7, b: 0.7, a: 0.5 },
            storeOp: "store",
            resolveTarget: context.getCurrentTexture().createView(),
        }],
    })
    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, zoneVertexBuffer)
    drawZone.setVertexBuffer(1, zoneUvBuffer)
    drawZone.setIndexBuffer(zoneIndexBuffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForHex)
    drawZone.drawIndexed(hexagon1.zoneIndices.length)

    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, hexagonVertexBuffer)
    drawZone.setVertexBuffer(1, hexagonUvBuffer)
    drawZone.setIndexBuffer(hexagonIndexBuffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForZone)
    drawZone.drawIndexed(hexagon1.hexagonIndices.length)

    drawZone.end()

    const commandBuffer = encoder.finish();
    device.queue.submit([commandBuffer]);
}

render()