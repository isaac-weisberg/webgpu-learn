import { animationTime } from './animationTime'
import { ArrayWithGPUBuffer } from './ArrayWithGPUBuffer'
import { CameraControler } from './CameraControler'
import * as hexagon1 from './hexagon1'
import { Matrix4x4Identity, Matrix4x4L, translateWorld } from './math'
import { MonkeyController } from './MonkeyController'
import { MVPHighlightedVertexRenderer } from './MVPHighlightedVertexRenderer'
import { MVPVisualizer } from './MVPVisualizer'
import { NoclipCameraController } from './NoclipCameraController'
import drawHexagon1Url from './drawHexagon1.wgsl?url'

export { }
const l = console.log

const canvas = document.getElementById('canvas') as HTMLCanvasElement

const adapter = await navigator.gpu.requestAdapter()

const device = await adapter!.requestDevice()

const context = canvas!.getContext("webgpu")!
const canvasFormat = navigator.gpu.getPreferredCanvasFormat()
device.addEventListener('uncapturederror', event => {
    l(event.error.message)
})

context.configure({
    device: device,
    format: canvasFormat,
})

const msaaSamples = 4
const msaaColorBufferFormat = 'bgra8unorm'
const msaaDepthStencilFormat = 'depth24plus'

const msaaColorBuf = device.createTexture({
    size: [canvas.width, canvas.height],
    format: msaaColorBufferFormat,
    sampleCount: msaaSamples,
    usage: GPUTextureUsage.RENDER_ATTACHMENT
})

const msaaDepthBuf = device.createTexture({
    size: [canvas.width, canvas.height],
    format: msaaDepthStencilFormat,
    sampleCount: msaaSamples,
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
})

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

function lazyNDCSpaceVerticesToUvs(vertices: number[]): number[] {
    if (vertices.length % 3 != 0) {
        throw 'bro your vertices are not all 3 component'
    }

    const vertexCount = vertices.length / 3

    const res = Array(vertexCount * 2)
    for (let vertex = 0; vertex < vertexCount; vertex++) {
        const x = vertices[vertex * 3 + 0]
        const y = vertices[vertex * 3 + 1]

        // assuming all vertices are in NDC
        // -1 => -1 + 1 = 0; 0 * 0.5 = 0
        // -0.5 => -0.5 + 1 = 0.5; 0.5 * 0.5 = 0.25
        // 0.5 => 0.5 + 1 = 1.5; 1.5 * 0.5 = 0.75
        // 1 => 1 + 1 = 2; 2 * 0.5 = 1 okay seems legit
        const normedX = (x + 1) * 0.5
        const normedY = (y + 1) * 0.5
        const flippedY = 1 - normedY

        res[vertex * 2 + 0] = normedX
        res[vertex * 2 + 1] = flippedY
    }
    return res
}

const zoneUvBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'zoneUvBuffer',
    vals: lazyNDCSpaceVerticesToUvs(hexagon1.zoneVertices),
    usage: GPUBufferUsage.VERTEX,
})

const hexagonUvBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'hexagonUvBuffer',
    vals: lazyNDCSpaceVerticesToUvs(hexagon1.hexagonVertices),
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
    { source: monkeyBitmap },
    { texture: monkeyTexture },
    { width: monkeyBitmap.width, height: monkeyBitmap.height }
)

async function getShaderText(path: string) {
    const res = await fetch(path)
    return await res.text()
}

const hexagonShaderModule = device.createShaderModule({
    label: 'Zone shader',
    code: await getShaderText(drawHexagon1Url),
})

const vertexBufferLayout: GPUVertexBufferLayout = {
    arrayStride: hexagonVertexBuffer.array.BYTES_PER_ELEMENT * 3, // assuming zoneVertices have this same stride
    attributes: [{
        format: "float32x3",
        offset: 0,
        shaderLocation: 0,
    }],
}

const uvBufferLayout: GPUVertexBufferLayout = {
    arrayStride: hexagonUvBuffer.array.BYTES_PER_ELEMENT * 2, // assuming zoneUvs have this same stride
    attributes: [{
        format: "float32x2",
        offset: 0,
        shaderLocation: 1,
    }],
}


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
    },
    primitive: {
        cullMode: 'back',
    },
    depthStencil: {
        depthWriteEnabled: true,
        format: msaaDepthStencilFormat,
        depthCompare: 'greater',
    }
})

const hexagonModelTransformBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    numberOfVals: 16,
    usage: GPUBufferUsage.UNIFORM,
})

const zoneModelTransformBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    numberOfVals: 16,
    usage: GPUBufferUsage.UNIFORM,
})

const hexagonGridSize = 100
const hexagonInstancesCount = hexagonGridSize * hexagonGridSize
const hexagonInstancesArrayBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'hexagonInstanceBuffer',
    numberOfVals: Matrix4x4L * hexagonInstancesCount,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
})

function populateHexagonInstanceBuffer() {
    for (let i = 0; i < hexagonInstancesCount; i++) {
        const column = Math.floor(i % hexagonGridSize)
        const row = Math.floor(i / hexagonGridSize)
        const matrix = translateWorld(Matrix4x4Identity(), [column * 1.75, row * 1.75, -i * 0.005])
        for (let el = 0; el < matrix.length; el++) {
            hexagonInstancesArrayBuffer.array[i * Matrix4x4L + el] = matrix[el]
        }
    }
    hexagonInstancesArrayBuffer.dirty = true
    hexagonInstancesArrayBuffer.flushIfNeeded()
}
populateHexagonInstanceBuffer()

const vpArrayBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    label: 'vpArrayBuffer',
    numberOfVals: Matrix4x4L,
    usage: GPUBufferUsage.UNIFORM,
})

const vertexBindGroupHexagon = device.createBindGroup({
    label: 'vertexHexagonBindGroup',
    entries: [
        {
            binding: 0,
            resource: hexagonModelTransformBuffer.buffer,
        },
        {
            binding: 1,
            resource: hexagonInstancesArrayBuffer.buffer,
        },
        {
            binding: 2,
            resource: vpArrayBuffer.buffer,
        },
    ],
    layout: hexagonPipeline.getBindGroupLayout(0)
})

const vertexBindGroupZone = device.createBindGroup({
    label: 'vertexZoneBindGroup',
    entries: [
        {
            binding: 0,
            resource: zoneModelTransformBuffer.buffer,
        },
        {
            binding: 1,
            resource: hexagonInstancesArrayBuffer.buffer,
        },
        {
            binding: 2,
            resource: vpArrayBuffer.buffer,
        },
    ],
    layout: hexagonPipeline.getBindGroupLayout(0)
})

const hexagonFlatColorForHex = new ArrayWithGPUBuffer(Float32Array, { device, vals: [0.1, 0.2, 0.9, 1], usage: GPUBufferUsage.UNIFORM })
const hexagonFlatColorForZone = new ArrayWithGPUBuffer(Float32Array, { device, vals: [0.6, 0.2, 0.2, 1], usage: GPUBufferUsage.UNIFORM })

const sampler = device.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
})

const fragmentHexagonBindGroupForHex = device.createBindGroup({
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
    layout: hexagonPipeline.getBindGroupLayout(1),
})
const fragmentHexagonBindGroupForZone = device.createBindGroup({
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
    layout: hexagonPipeline.getBindGroupLayout(1),
})

function update(timestamp: number) {
    monkeyController.update(timestamp)

    const hexagonTransform = translateWorld(Matrix4x4Identity(), monkeyController.hexagonsPositionVector)
    hexagonModelTransformBuffer.update(hexagonTransform)

    const zoneTransform = translateWorld(Matrix4x4Identity(), monkeyController.zonePositionVector)
    zoneModelTransformBuffer.update(zoneTransform)

    noclipCameraController.update(timestamp)
    cameraController.rebuildVpMatrixIfNeeded()
    vpArrayBuffer.update(cameraController.vpMatrix)
}

const hexagonRenderBundle = (() => {
    const drawZone = device.createRenderBundleEncoder({
        colorFormats: [msaaColorBufferFormat],
        depthStencilFormat: msaaDepthStencilFormat,
        sampleCount: msaaSamples,
    })
    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, zoneVertexBuffer.buffer)
    drawZone.setVertexBuffer(1, zoneUvBuffer.buffer)
    drawZone.setIndexBuffer(zoneIndexBuffer.buffer, 'uint16')
    drawZone.setBindGroup(0, vertexBindGroupZone)
    drawZone.setBindGroup(1, fragmentHexagonBindGroupForZone)
    drawZone.drawIndexed(hexagon1.zoneIndices.length, hexagonInstancesCount)

    drawZone.setPipeline(hexagonPipeline)
    drawZone.setVertexBuffer(0, hexagonVertexBuffer.buffer)
    drawZone.setVertexBuffer(1, hexagonUvBuffer.buffer)
    drawZone.setIndexBuffer(hexagonIndexBuffer.buffer, 'uint16')
    drawZone.setBindGroup(0, vertexBindGroupHexagon)
    drawZone.setBindGroup(1, fragmentHexagonBindGroupForHex)
    drawZone.drawIndexed(hexagon1.hexagonIndices.length, hexagonInstancesCount)

    const bundle = drawZone.finish({
        label: 'drawZoneRenderBundle'
    })

    return bundle
})()


const monkeyController = new MonkeyController()
const cameraController = new CameraControler()
const noclipCameraController = new NoclipCameraController(canvas, cameraController)
const resolutionBuffer = new ArrayWithGPUBuffer(Float32Array, {
    device,
    vals: [canvas.width, canvas.height],
    usage: GPUBufferUsage.UNIFORM,
})

const highlightedVertexRenderer = new MVPHighlightedVertexRenderer({
    device,
    vpArrayBuffer,
    depthStencilFormat: msaaDepthStencilFormat,
    colorAttachementFormat: canvasFormat,
    cameraController: cameraController,
    resolutionBuffer,
})

await highlightedVertexRenderer.setup()

const mvpVisualizer = new MVPVisualizer({
    device,
    vpArrayBuffer: vpArrayBuffer,
    highlightedVertexRenderer: highlightedVertexRenderer,
    colorAttachmentFormat: canvasFormat,
    depthStencilFormat: msaaDepthStencilFormat
})

await mvpVisualizer.setup()

function encodeCommands() {
    const encoder = device.createCommandEncoder()

    const renderPass = encoder.beginRenderPass({
        colorAttachments: [{
            view: msaaColorBuf.createView(),
            loadOp: "clear",
            clearValue: { r: 0.3, g: 0.7, b: 0.7, a: 0.5 },
            storeOp: "store",
            resolveTarget: context.getCurrentTexture().createView(),
        }],
        depthStencilAttachment: {
            view: msaaDepthBuf.createView(),
            depthLoadOp: 'clear',
            depthClearValue: 0,
            depthStoreOp: 'discard',
        }
    })

    renderPass.executeBundles([hexagonRenderBundle])

    // MVP visualizer
    mvpVisualizer.encodeDraw(renderPass)
    highlightedVertexRenderer.encodeDraw(renderPass)


    renderPass.end()

    const commandBuffer = encoder.finish()
    device.queue.submit([commandBuffer])
}


let needsRender = true
let waitingForRender = true
function render(timestamp: number) {
    waitingForRender = false
    update(timestamp)
    encodeCommands()
    needsRender = monkeyController.willWantToRenderMore
        || noclipCameraController.wantToRenderMore
    if (needsRender) {
        waitingForRender = true
        requestAnimationFrame(render)
    }
}

const onWantRender = () => {
    if (!waitingForRender) {
        waitingForRender = true
        requestAnimationFrame(render)
    }
}

monkeyController.onWantRender = onWantRender
noclipCameraController.onWantsRender = onWantRender
mvpVisualizer.onWantRedraw = onWantRender

needsRender = true
waitingForRender = true
render(animationTime())
