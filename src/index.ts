import { ArrayWithGPUBuffer, ArrayWithGPUBufferInput } from './ArrayWithGPUBuffer.js';
import * as hexagon1 from './hexagon1.js'

export { }
const l = console.log

const canvas = document.getElementById('canvas') as HTMLCanvasElement

const adapter = await navigator.gpu.requestAdapter();

const device = await adapter!.requestDevice();

const context = canvas!.getContext("webgpu")!;
const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
device.addEventListener('uncapturederror', event => {
    l(event.error.message);
});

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

const zoneVertexBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'zoneVertexBuffer',
    vals: hexagon1.zoneVertices,
    usage: GPUBufferUsage.VERTEX,
})

const zoneIndexBuffer = new ArrayWithGPUBuffer(Uint16Array, {
    device,
    label: 'zoneIndexBuffer',
    vals: hexagon1.zoneIndices,
    usage: GPUBufferUsage.INDEX,
})

const hexagonVertexBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'hexagonVertexBuffer',
    vals: hexagon1.hexagonVertices,
    usage: GPUBufferUsage.VERTEX,
})

const hexagonIndexBuffer = new ArrayWithGPUBuffer(Uint16Array, {
    device,
    label: 'hexagonIndexBuffer',
    vals: hexagon1.hexagonIndices,
    usage: GPUBufferUsage.INDEX,
})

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

const zoneUvBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'zoneUvBuffer',
    vals: hexagon1.zoneVertices.map(lazyClipSpaceToUv),
    usage: GPUBufferUsage.VERTEX,
})

const hexagonUvBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'hexagonUvBuffer',
    vals: hexagon1.hexagonVertices.map(lazyClipSpaceToUv),
    usage: GPUBufferUsage.VERTEX,
})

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
    arrayStride: hexagonVertexBuffer.array.BYTES_PER_ELEMENT * 2, // assuming zoneVertices have this same stride
    attributes: [{
        format: "float32x2",
        offset: 0,
        shaderLocation: 0,
    }],
};

const uvBufferLayout: GPUVertexBufferLayout = {
    arrayStride: hexagonUvBuffer.array.BYTES_PER_ELEMENT * 2, // assuming zoneUvs have this same stride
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

function Color4(params: ArrayWithGPUBufferInput): ArrayWithGPUBuffer<Float32Array<ArrayBuffer>> {
    if (params.vals.length != 4) {
        throw `got color vector with ${params.vals.length} elems, expected 4`
    }
    return new ArrayWithGPUBuffer(Float32Array, params)
}

const hexagonFlatColorForHex = Color4({device, vals: [0.1, 0.2, 0.9, 1], usage: GPUBufferUsage.UNIFORM})
const hexagonFlatColorForZone = Color4({device, vals: [0.6, 0.2, 0.2, 1], usage: GPUBufferUsage.UNIFORM})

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
    drawZone.setVertexBuffer(0, zoneVertexBuffer.buffer)
    drawZone.setVertexBuffer(1, zoneUvBuffer.buffer)
    drawZone.setIndexBuffer(zoneIndexBuffer.buffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForHex)
    drawZone.drawIndexed(hexagon1.zoneIndices.length)

    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, hexagonVertexBuffer.buffer)
    drawZone.setVertexBuffer(1, hexagonUvBuffer.buffer)
    drawZone.setIndexBuffer(hexagonIndexBuffer.buffer, 'uint16')
    drawZone.setBindGroup(0, hexagonBindGroupForZone)
    drawZone.drawIndexed(hexagon1.hexagonIndices.length)

    drawZone.end()

    const commandBuffer = encoder.finish();
    device.queue.submit([commandBuffer]);
}

render()