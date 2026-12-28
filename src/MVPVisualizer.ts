import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer.js"
import { CameraControler } from "./CameraControler.js"
import * as cubeData from './cubeData.js'
import { concating, mat4x4Apply, Matrix4x4, Matrix4x4Identity, QuaternionFromAxisAngle, QuatHamiltonProduct, quatToMatrix, translateWorld, Vector3, Vector4 } from "./math.js"

const modes = ['asset', 'model', 'view', 'clipZ', 'clipW', 'ndc'] as const

export class MVPVisualizer {
    mode = 0
    mvpVisualizerCam = new CameraControler()
    pipeline: GPURenderPipeline
    assetVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    modelVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    viewVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    clipZVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    clipWVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    ndcVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    indexBuffer: ArrayWithGPUBuffer<Uint16Array>
    uvBuffer: ArrayWithGPUBuffer<Float32Array>
    infobox = document.getElementById('infobox') as HTMLDivElement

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

        function verticedMatriced(m: Matrix4x4): Vector4[] {
            const res: Vector4[] = Array(vertexCount)
            for (let vertex = 0; vertex < vertexCount; vertex++) {
                const clipVector: Vector4 = [
                    cubeData.vertices[3 * vertex + 0],
                    cubeData.vertices[3 * vertex + 1],
                    cubeData.vertices[3 * vertex + 2],
                    1
                ]

                const transformedVector = mat4x4Apply(m, clipVector)

                res[vertex] = transformedVector
            }
            return res
        }

        function hexagonsMatriced(m: Matrix4x4, keep: 'xyz' | 'xyw' | 'ndc'): number[] {
            const res: number[] = Array(cubeData.vertices.length)

            const matriced = verticedMatriced(m)

            for (let vertex = 0; vertex < matriced.length; vertex++) {
                let resultVertex: Vector3
                const transformedVector = matriced[vertex]
                switch (keep) {
                    case 'xyz':
                        resultVertex = [
                            transformedVector[0],
                            transformedVector[1],
                            transformedVector[2],
                        ]
                        break
                    case 'xyw':
                        resultVertex = [
                            transformedVector[0],
                            transformedVector[1],
                            transformedVector[3],
                        ]
                        break
                    case 'ndc':
                        const w = transformedVector[3]
                        resultVertex = [
                            transformedVector[0] / w,
                            transformedVector[1] / w,
                            transformedVector[2] / w,
                        ]
                }

                res[vertex * 3 + 0] = resultVertex[0]
                res[vertex * 3 + 1] = resultVertex[1]
                res[vertex * 3 + 2] = resultVertex[2]
            }

            return res
        }

        function hexagonsBufferMatriced(m: Matrix4x4, keep: 'xyz' | 'xyw' | 'ndc'): ArrayWithGPUBuffer<Float32Array> {
            const newVertices = hexagonsMatriced(m, keep)

            return new ArrayWithGPUBuffer(Float32Array, {
                device,
                vals: newVertices,
                usage: GPUBufferUsage.VERTEX,
            })
        }

        const clipVertices = verticedMatriced(concating(this.mvpVisualizerCam.vpMatrix, modelTransform))

        this.assetVerticesBuffer = hexagonsBufferMatriced(Matrix4x4Identity(), 'xyz')
        this.modelVerticesBuffer = hexagonsBufferMatriced(modelTransform, 'xyz')
        this.viewVerticesBuffer = hexagonsBufferMatriced(concating(this.mvpVisualizerCam.viewMatrix, modelTransform), 'xyz')
        this.clipZVerticesBuffer = hexagonsBufferMatriced(concating(this.mvpVisualizerCam.vpMatrix, modelTransform), 'xyz')
        this.clipWVerticesBuffer = hexagonsBufferMatriced(concating(this.mvpVisualizerCam.vpMatrix, modelTransform), 'xyw')
        this.ndcVerticesBuffer = hexagonsBufferMatriced(concating(this.mvpVisualizerCam.vpMatrix, modelTransform), 'ndc')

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
        let additionalInfo: string = (() => {
            switch (mode) {
                case 'ndc':
                    let numbersSeen = new Set<number>()

                    for (let i = 0; i < this.ndcVerticesBuffer.array.length / 3; i++) {
                        const z = this.ndcVerticesBuffer.array[i * 3 + 2]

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
        Tracking vertex: ${2}
        ${additionalInfo}
        `
    }

    getRelevantVertexBuffer(): ArrayWithGPUBuffer<Float32Array> {
        const mode = modes[this.mode]
        switch (mode) {
            case 'asset':
                return this.assetVerticesBuffer
            case 'model':
                return this.modelVerticesBuffer
            case 'view':
                return this.viewVerticesBuffer
            case 'clipZ':
                return this.clipZVerticesBuffer
            case 'clipW':
                return this.clipWVerticesBuffer
            case 'ndc':
                return this.ndcVerticesBuffer
        }
    }
}