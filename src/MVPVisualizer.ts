import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer.js"
import { CameraControler } from "./CameraControler.js"
import * as cubeData from './cubeData.js'
import { concating, mat4x4Apply, Matrix4x4, Matrix4x4Identity, QuaternionFromAxisAngle, QuatHamiltonProduct, quatToMatrix, translateWorld, Vector3, Vector4 } from "./math.js"

const modes = ['asset', 'model', 'view', 'clipZ', 'clipW', 'ndc'] as const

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
    mode = 0
    mvpVisualizerCam = new CameraControler()
    pipeline: GPURenderPipeline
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

    bindGroup0: GPUBindGroup
    fragmentBindGroup: GPUBindGroup
    onWantRedraw: () => void = () => { }

    constructor(params: { device: GPUDevice, vpArrayBuffer: ArrayWithGPUBuffer<Float32Array>, pipeline: GPURenderPipeline, fragmentBindGroup: GPUBindGroup }) {
        const device = params.device
        this.pipeline = params.pipeline
        this.fragmentBindGroup = params.fragmentBindGroup

        if (cubeData.vertices.length % 3 !== 0) {
            throw 'fuck you mvpviz cubeData.vertices.length % 3 !== 0'
        }
        const vertexCount = cubeData.vertices.length / 3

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

        function verticesArrayFromHomogenous(vertices: number[], keep: 'xyz' | 'xyw'): number[] {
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

        function verticesBufferFromHomogenous(vertices: number[], keep: 'xyz' | 'xyw'): ArrayWithGPUBuffer<Float32Array> {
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
                res[i * 4 + 0] = res[i * 4 + 0] / res[i * 4 + 3]
                res[i * 4 + 1] = res[i * 4 + 1] / res[i * 4 + 3]
                res[i * 4 + 2] = res[i * 4 + 2] / res[i * 4 + 3]
                res[i * 4 + 3] = res[i * 4 + 3] / res[i * 4 + 3]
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

        this.bindGroup0 = device.createBindGroup({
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
                    resource: params.vpArrayBuffer.buffer,
                },
            ],
            layout: params.pipeline.getBindGroupLayout(0)
        })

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
                this.onWantRedraw()
                this.updateInfoBox()
            }
        })
        this.updateInfoBox()
    }

    encodeDraw(renderPass: GPURenderPassEncoder) {
        renderPass.setPipeline(this.pipeline)
        renderPass.setVertexBuffer(0, this.getRelevantVertexBuffer().buffer)
        renderPass.setVertexBuffer(1, this.uvBuffer.buffer)
        renderPass.setIndexBuffer(this.indexBuffer.buffer, 'uint16')
        renderPass.setBindGroup(0, this.bindGroup0)
        renderPass.setBindGroup(1, this.fragmentBindGroup)
        renderPass.drawIndexed(this.indexBuffer.array.length, 1)
    }

    updateInfoBox() {
        const trackedVertex = 2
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
        function extractFromHomogenousBuffer(array: number[], i: number): Vector4 {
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
        const trackedVertexString: string = (() => {
            switch (mode) {
                case 'ndc':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.ndc, trackedVertex))
                case 'asset':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.asset, trackedVertex))
                case 'model':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.model, trackedVertex))
                case 'view':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.view, trackedVertex))
                case 'clipW':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.clip, trackedVertex))
                case 'clipW':
                    return toStringV4(extractFromHomogenousBuffer(this.verticesWithW.clip, trackedVertex))
                default:
                    return 'sigh why does typescript still not have proper pattern matching, cool compiler bug that i need this default despite everything being exhausted'
            }
        })()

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
                default:
                    return ''
            }
        })()

        this.infobox.innerText = `Mode: ${mode};
        Tracking vertex: ${2} ${trackedVertexString}
        ${additionalInfo}
        `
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