import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer.js"
import { CameraControler } from "./CameraControler.js"
import * as cubeData from './cubeData'
import mvpCubeShaderUrl from './mvpCubeShader.wgsl?url'
import { concating, mat4x4Apply, type Matrix4x4, Matrix4x4Identity, QuaternionFromAxisAngle, QuatHamiltonProduct, quatToMatrix, translateWorld, type Vector3, type Vector4 } from "./math.js"
import { MVPHighlightedVertexRenderer } from "./MVPHighlightedVertexRenderer.js"

const modes = ['asset', 'model', 'view', 'clipZ', 'clipW', 'ndc'] as const
type Mode = (typeof modes)[number]
type KeepMode = 'xyz' | 'xyw'

interface MVPVisualizerParams {
    device: GPUDevice,
    vpArrayBuffer: ArrayWithGPUBuffer<Float32Array>,
    highlightedVertexRenderer: MVPHighlightedVertexRenderer,
    colorAttachmentFormat: GPUTextureFormat
    depthStencilFormat: GPUTextureFormat
}

function cubeVerticesMatricedWithW(m: Matrix4x4): number[] {
    if (cubeData.vertices.length % 3 !== 0) {
        throw 'awoooga'
    }
    const vertexCount = cubeData.vertices.length / 3
    let res: number[] = Array(vertexCount * 4)
    for (let vertex = 0; vertex < vertexCount; vertex++) {
        const clipVector: Vector4 = [
            cubeData.vertices[3 * vertex + 0],
            cubeData.vertices[3 * vertex + 1],
            cubeData.vertices[3 * vertex + 2],
            1
        ]

        const transformedVector = mat4x4Apply(m, clipVector)

        res[4 * vertex + 0] = transformedVector[0]
        res[4 * vertex + 1] = transformedVector[1]
        res[4 * vertex + 2] = transformedVector[2]
        res[4 * vertex + 3] = transformedVector[3]
    }
    return res
}

export class MVPVisualizer {
    didSetup = false
    mode = 0
    mvpVisualizerCam = new CameraControler()
    params: MVPVisualizerParams
    indexBuffer: ArrayWithGPUBuffer<Uint16Array>
    uvBuffer: ArrayWithGPUBuffer<Float32Array>
    infobox = document.getElementById('infobox') as HTMLDivElement

    verticesBuffers: {
        asset: ArrayWithGPUBuffer<Float32Array>
        model: ArrayWithGPUBuffer<Float32Array>
        view: ArrayWithGPUBuffer<Float32Array>
        clipW: ArrayWithGPUBuffer<Float32Array>
        clipZ: ArrayWithGPUBuffer<Float32Array>
        ndc: ArrayWithGPUBuffer<Float32Array>
    }

    verticesWithW: {
        asset: number[]
        model: number[]
        view: number[]
        clip: number[]
        ndc: number[]
    }

    initialized?: {
        pipeline: GPURenderPipeline
        vertexBindGroup: GPUBindGroup
        fragmentBindGroup: GPUBindGroup
    }

    trackedVertex = 2
    onWantRedraw: () => void = () => { }

    constructor(params: MVPVisualizerParams) {
        this.params = params
        const device = params.device

        if (cubeData.vertices.length % 3 !== 0) {
            throw 'fuck you mvpviz cubeData.vertices.length % 3 !== 0'
        }

        const modelTransform: Matrix4x4 = (() => {
            const rotX = QuaternionFromAxisAngle([1, 0, 0], Math.PI / 6)
            const rotY = QuaternionFromAxisAngle([0, 1, 0], Math.PI / 6)
            const rotZ = QuaternionFromAxisAngle([0, 0, 1], Math.PI / 6)
            const totalRot = QuatHamiltonProduct(rotZ, QuatHamiltonProduct(rotY, rotX))
            const rotMatrix = quatToMatrix(totalRot)
            const translated = translateWorld(rotMatrix, [0, 0, 20])
            return translated
        })()
        this.mvpVisualizerCam.pos = [0, 0, 23]
        this.mvpVisualizerCam.far = 5
        this.mvpVisualizerCam.near = 1
        this.mvpVisualizerCam.dirty = true
        this.mvpVisualizerCam.rebuildVpMatrixIfNeeded()

        this.indexBuffer = new ArrayWithGPUBuffer(Uint16Array, {
            device,
            vals: cubeData.indices,
            usage: GPUBufferUsage.INDEX
        })

        this.uvBuffer = new ArrayWithGPUBuffer(Float32Array, {
            device,
            vals: cubeData.uvs,
            usage: GPUBufferUsage.VERTEX,
        })

        function verticesArrayFromHomogenous(vertices: number[], keep: KeepMode): number[] {
            if (vertices.length % 4 !== 0) {
                throw 'fuck'
            }
            const vertexCount = vertices.length / 4
            const res: number[] = Array(vertexCount * 3)

            for (let vertex = 0; vertex < vertexCount; vertex++) {
                let resultVertex: Vector3
                switch (keep) {
                    case 'xyz':
                        resultVertex = [
                            vertices[4 * vertex + 0],
                            vertices[4 * vertex + 1],
                            vertices[4 * vertex + 2],
                        ]
                        break
                    case 'xyw':
                        resultVertex = [
                            vertices[4 * vertex + 0],
                            vertices[4 * vertex + 1],
                            vertices[4 * vertex + 3],
                        ]
                        break
                }

                res[vertex * 3 + 0] = resultVertex[0]
                res[vertex * 3 + 1] = resultVertex[1]
                res[vertex * 3 + 2] = resultVertex[2]
            }

            return res
        }

        function verticesBufferFromHomogenous(vertices: number[], keep: KeepMode): ArrayWithGPUBuffer<Float32Array> {
            const newVertices = verticesArrayFromHomogenous(vertices, keep)

            return new ArrayWithGPUBuffer(Float32Array, {
                device,
                vals: newVertices,
                usage: GPUBufferUsage.VERTEX,
            })
        }

        this.verticesWithW = {
            asset: cubeVerticesMatricedWithW(Matrix4x4Identity()),
            model: cubeVerticesMatricedWithW(modelTransform),
            view: cubeVerticesMatricedWithW(concating(this.mvpVisualizerCam.viewMatrix, modelTransform)),
            clip: cubeVerticesMatricedWithW(concating(this.mvpVisualizerCam.vpMatrix, modelTransform)),
            ndc: []
        }
        this.verticesWithW.ndc = (() => {
            const vertices = this.verticesWithW.clip
            const vertexCount = vertices.length / 4
            const res = Array(vertexCount * 4)
            for (let i = 0; i < vertexCount; i++) {
                res[i * 4 + 0] = vertices[i * 4 + 0] / vertices[i * 4 + 3]
                res[i * 4 + 1] = vertices[i * 4 + 1] / vertices[i * 4 + 3]
                res[i * 4 + 2] = vertices[i * 4 + 2] / vertices[i * 4 + 3]
                res[i * 4 + 3] = vertices[i * 4 + 3] / vertices[i * 4 + 3]
            }
            return res
        })()
        this.verticesBuffers = {
            asset: verticesBufferFromHomogenous(this.verticesWithW.asset, 'xyz'),
            model: verticesBufferFromHomogenous(this.verticesWithW.model, 'xyz'),
            view: verticesBufferFromHomogenous(this.verticesWithW.view, 'xyz'),
            clipZ: verticesBufferFromHomogenous(this.verticesWithW.clip, 'xyz'),
            clipW: verticesBufferFromHomogenous(this.verticesWithW.clip, 'xyw'),
            ndc: verticesBufferFromHomogenous(this.verticesWithW.ndc, 'xyz')
        }

        window.addEventListener('keydown', (ev: KeyboardEvent) => {
            if (ev.repeat) {
                return
            }
            if (ev.code == 'KeyM') {
                if (this.mode == modes.length - 1) {
                    this.mode = 0
                } else {
                    this.mode += 1
                }
                console.log('new mode', modes[this.mode])
                this.updateHighlightedVertex()
                this.onWantRedraw()
                this.updateInfoBox()
            }
        })
        this.updateHighlightedVertex()
        this.updateInfoBox()
    }

    async setup() {
        if (this.didSetup) return
        this.didSetup = true
        const device = this.params.device

        const cubeTextureAtlasBlob = await fetch(new URL('/res/master_frame_400x600.jpg', import.meta.url)).then(res => res.blob())
        const cubeTextureImageBitmap = await createImageBitmap(cubeTextureAtlasBlob, {
            colorSpaceConversion: 'none',
        })
        const targetw = 200
        const targeth = 200
        const cubeTexture = device.createTexture({
            format: 'bgra8unorm',
            size: {
                width: targetw,
                height: targeth,
                depthOrArrayLayers: 6,
            },
            usage: GPUTextureUsage.COPY_DST
                | GPUTextureUsage.RENDER_ATTACHMENT
                | GPUTextureUsage.TEXTURE_BINDING,
        })

        for (let face = 0; face < 6; face++) {
            const faceSourceOrigin = [face % 2 * targetw, face % 3 * targeth]
            const targetDepth = face

            this.params.device.queue.copyExternalImageToTexture(
                {
                    source: cubeTextureImageBitmap,
                    origin: faceSourceOrigin,
                    flipY: true,
                },
                {
                    texture: cubeTexture,
                    origin: [0, 0, targetDepth],
                },
                { width: targetw, height: targeth, depthOrArrayLayers: 1 }
            )
        }

        const sampler = device.createSampler({
            addressModeU: 'repeat',
            addressModeV: 'repeat',
            magFilter: "linear",
            minFilter: "linear",
            mipmapFilter: "linear",
        })


        const shaderText = await fetch(mvpCubeShaderUrl).then(res => res.text())
        const shaderModule = device.createShaderModule({
            label: 'MvpCubeShader',
            code: shaderText,
        })

        const pipeline = device.createRenderPipeline({
            layout: 'auto',
            label: 'mvpCubeRenderPipeline',
            vertex: {
                module: shaderModule,
                entryPoint: "vertexMain",
                buffers: [
                    {
                        arrayStride: this.verticesBuffers.asset.array.BYTES_PER_ELEMENT * 3,
                        attributes: [
                            {
                                format: 'float32x3',
                                offset: 0,
                                shaderLocation: 0
                            }
                        ]
                    },
                    {
                        arrayStride: this.uvBuffer.array.BYTES_PER_ELEMENT * 2,
                        attributes: [
                            {
                                format: 'float32x2',
                                offset: 0,
                                shaderLocation: 1
                            }
                        ]
                    }
                ]
            },
            fragment: {
                module: shaderModule,
                entryPoint: "fragmentMain",
                targets: [{
                    format: this.params.colorAttachmentFormat
                }]
            },
            multisample: {
                alphaToCoverageEnabled: true,
                count: 4,
            },
            primitive: {
                cullMode: 'back',
            },
            depthStencil: {
                depthWriteEnabled: true,
                format: this.params.depthStencilFormat,
                depthCompare: 'greater',
            }
        })

        const fragmentBindGroup = device.createBindGroup({
            label: 'mvp cube fragment',
            entries: [
                {
                    binding: 0,
                    resource: sampler,
                },
                {
                    binding: 1,
                    resource: cubeTexture
                }
            ],
            layout: pipeline.getBindGroupLayout(1),
        })

        const instancesArrayBuffer = new ArrayWithGPUBuffer(Float32Array, {
            device,
            label: 'mvpVisInstanceBuffer',
            vals: Matrix4x4Identity(),
            usage: GPUBufferUsage.STORAGE,
        })
        const modelArrayBuffer = new ArrayWithGPUBuffer(Float32Array, {
            device,
            label: 'mvpVisModelBuffer',
            vals: Matrix4x4Identity(),
            usage: GPUBufferUsage.UNIFORM,
        })

        const vertexBindGroup = device.createBindGroup({
            label: 'mvpVisualizerBindGroup',
            entries: [
                {
                    binding: 0,
                    resource: modelArrayBuffer.buffer,
                },
                {
                    binding: 1,
                    resource: instancesArrayBuffer.buffer,
                },
                {
                    binding: 2,
                    resource: this.params.vpArrayBuffer.buffer,
                },
            ],
            layout: pipeline.getBindGroupLayout(0)
        })

        this.initialized = {
            pipeline,
            vertexBindGroup,
            fragmentBindGroup,
        }
    }

    encodeDraw(renderPass: GPURenderPassEncoder) {
        const initialized = this.initialized
        if (!initialized) return

        renderPass.setPipeline(initialized.pipeline)
        renderPass.setVertexBuffer(0, this.getRelevantVertexBuffer().buffer)
        renderPass.setVertexBuffer(1, this.uvBuffer.buffer)
        renderPass.setIndexBuffer(this.indexBuffer.buffer, 'uint16')
        renderPass.setBindGroup(0, initialized.vertexBindGroup)
        renderPass.setBindGroup(1, initialized.fragmentBindGroup)
        renderPass.drawIndexed(this.indexBuffer.array.length, 1)
    }

    updateInfoBox() {
        const mode = modes[this.mode]
        const topFaceVertexIndices: number[] = []
        for (let v = 0; v < cubeData.vertices.length / 3; v++) {
            if (cubeData.vertices[3 * v + 1] > 0) {
                topFaceVertexIndices.push(v)
            }
        }
        function toStringV4(v: Vector4): string {
            return `(${v[0].toFixed(4)}, ${v[1].toFixed(4)}, ${v[2].toFixed(4)}, ${v[3].toFixed(4)})`
        }
        const trackedVertexString: string = toStringV4(this.currentTrackedVertexFromHomogenousBuffer())

        const additionalInfo: string = (() => {
            switch (mode) {
                case 'ndc':
                    let numbersSeen = new Set<number>()

                    for (let i = 0; i < this.verticesBuffers.ndc.array.length / 3; i++) {
                        const z = this.verticesBuffers.ndc.array[i * 3 + 2]

                        numbersSeen.add(z)
                    }
                    const numbersSeenArray = [...numbersSeen]
                    const avg = numbersSeenArray.reduce((res, val) => res + val, 0) / numbersSeenArray.length
                    return `NDC variety of z vals (avg: ${avg.toFixed(4)}): ${numbersSeenArray.map(val => val.toFixed(4)).join(', ')}`
                case 'clipW':
                case 'clipZ':
                    const fformatter = new Intl.NumberFormat(undefined, {
                        maximumFractionDigits: 4,
                    })
                    function f(n: number): string {
                        return fformatter.format(n)
                    }

                    const vv = this.vertexFromHomogenousBuffer('view', this.trackedVertex)
                    const cP = this.vertexFromHomogenousBuffer('clipW', this.trackedVertex)
                    const pm = this.mvpVisualizerCam.projectionMatrix
                    return `\
viewVertex = ${toStringV4(vv)}
clipVertex = ${toStringV4(cP)}
proj m22 (near / (far - near)) = \
(${this.mvpVisualizerCam.near} / (${this.mvpVisualizerCam.far} - ${this.mvpVisualizerCam.near})) = \
${this.mvpVisualizerCam.projectionMatrix[2 * 4 + 2]}
proj m32 (near * far / (far - near)) = \
(${this.mvpVisualizerCam.near} * ${this.mvpVisualizerCam.far} / (${this.mvpVisualizerCam.far} - ${this.mvpVisualizerCam.near})) = \
${this.mvpVisualizerCam.projectionMatrix[3 * 4 + 2]}
clipVertex.z = pm02 * vvx + pm12 * vvy + pm22 * vvz + pm32 * vvw
    = ${f(pm[4 * 0 + 2])} * ${f(vv[0])} + ${f(pm[4 * 1 + 2])} * ${f(vv[1])} + ${f(pm[4 * 2 + 2])} * ${f(vv[2])} + ${f(pm[4 * 3 + 2])} * ${f(vv[3])}
    = ${f(cP[2])}
clipVertex.w = pm03 * vvx + pm13 * vvy + pm23 * vvz + pm33 * vvw
    = ${f(pm[4 * 0 + 3])} * ${f(vv[0])} + ${f(pm[4 * 1 + 3])} * ${f(vv[1])} + ${f(pm[4 * 2 + 3])} * ${f(vv[2])} + ${f(pm[4 * 3 + 3])} * ${f(vv[3])}
    = ${f(cP[3])}

viewMatrix = ${this.mvpVisualizerCam.viewMatrix.map(f).j()}
projectionMatrix = ${pm.map(f).j()}
fullVpMatrix = ${this.mvpVisualizerCam.vpMatrix.map(f).j()}
`
                default:
                    return ''
            }
        })()

        this.infobox.innerText = `Mode: ${mode};
Tracking vertex: ${2} ${trackedVertexString}
${additionalInfo}
`
    }

    updateHighlightedVertex() {
        const currentTrackedVertex = this.currentTrackedVertexFromHomogenousBuffer()
        let vertexToHighlight: Vector3
        if (modes[this.mode] == 'clipW') {
            vertexToHighlight = [currentTrackedVertex[0], currentTrackedVertex[1], currentTrackedVertex[3]]
        } else {
            vertexToHighlight = [currentTrackedVertex[0], currentTrackedVertex[1], currentTrackedVertex[2]]
        }
        this.params.highlightedVertexRenderer.updateHighlightedVertex(vertexToHighlight)
    }

    currentTrackedVertexFromHomogenousBuffer(): Vector4 {
        return this.vertexFromHomogenousBuffer(modes[this.mode], this.trackedVertex)
    }

    vertexFromHomogenousBuffer(mode: Mode, index: number): Vector4 {
        const homogenousBuffer = (() => {
            switch (mode) {
                case 'ndc':
                    return this.verticesWithW.ndc
                case 'asset':
                    return this.verticesWithW.asset
                case 'model':
                    return this.verticesWithW.model
                case 'view':
                    return this.verticesWithW.view
                case 'clipW':
                    return this.verticesWithW.clip
                case 'clipZ':
                    return this.verticesWithW.clip
                // default:
                //     throw 'sigh why does typescript still not have proper pattern matching, cool compiler bug that i need this default despite everything being exhausted'
                //     throw `okay literally how?? mode=${this.mode} modeString=${modes[this.mode]}`
                // ah it turns out it was actually highlighting a real problem in my code
            }
        })()
        return this.extractFromHomogenousBuffer(homogenousBuffer, this.trackedVertex)
    }

    extractFromHomogenousBuffer(array: number[], i: number): Vector4 {
        if (array.length % 4 !== 0) {
            throw 'shit'
        }
        return [
            array[4 * i + 0],
            array[4 * i + 1],
            array[4 * i + 2],
            array[4 * i + 3],
        ]
    }

    getRelevantVertexBuffer(): ArrayWithGPUBuffer<Float32Array> {
        const mode = modes[this.mode]
        switch (mode) {
            case 'asset':
                return this.verticesBuffers.asset
            case 'model':
                return this.verticesBuffers.model
            case 'view':
                return this.verticesBuffers.view
            case 'clipZ':
                return this.verticesBuffers.clipZ
            case 'clipW':
                return this.verticesBuffers.clipW
            case 'ndc':
                return this.verticesBuffers.ndc
        }
    }
}

declare global {
    interface Array<T> {
        j(): string
    }
}

if (!Array.prototype.j) {
    Array.prototype.j = function <T>(this: T[]): string {
        return this.join(', ')
    }
}
