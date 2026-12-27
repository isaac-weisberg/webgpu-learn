import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer.js"
import { CameraControler } from "./CameraControler.js"
import { hexagonVertices } from "./hexagon1.js"
import { concating, mat4x4Apply, Matrix4x4, Matrix4x4Identity, QuaternionFromAxisAngle, quatToMatrix, translateWorld, Vector3, Vector4 } from "./math.js"

const modes = ['model', 'view', 'clipZ', 'clipW', 'ndc'] as const

export class MVPVisualizer {
    mode = 0
    mvpVisualizerCam = new CameraControler()
    modelVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    viewVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    clipZVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    clipWVerticesBuffer: ArrayWithGPUBuffer<Float32Array>
    ndcVerticesBuffer: ArrayWithGPUBuffer<Float32Array>

    bindGroup: GPUBindGroup
    onWantRedraw: () => void = () => { }

    constructor(params: { device: GPUDevice, vpArrayBuffer: ArrayWithGPUBuffer<Float32Array>, pipeline: GPURenderPipeline }) {
        const device = params.device

        if (hexagonVertices.length % 3 !== 0) {
            throw 'fuck you mvpviz hexagonVertices.length % 3 !== 0'
        }
        const vertexCount = hexagonVertices.length / 3

        const modelTransform = translateWorld(concating(quatToMatrix(QuaternionFromAxisAngle([0, 1, 0], Math.PI / 6)), Matrix4x4Identity()), [0, 0, 20])
        this.mvpVisualizerCam.pos = [0, 0, 23]
        this.mvpVisualizerCam.dirty = true
        this.mvpVisualizerCam.rebuildVpMatrixIfNeeded()

        function hexagonsMatriced(m: Matrix4x4, keep: 'xyz' | 'xyw' | 'ndc'): number[] {
            const res: number[] = Array(hexagonVertices.length)

            for (let vertex = 0; vertex < vertexCount; vertex++) {
                const clipVector: Vector4 = [
                    hexagonVertices[3 * vertex + 0],
                    hexagonVertices[3 * vertex + 1],
                    hexagonVertices[3 * vertex + 2],
                    1
                ]

                const transformedVector = mat4x4Apply(m, clipVector)

                let resultVertex: Vector3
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

                res[vertex * 3 + 0] = transformedVector[0]
                res[vertex * 3 + 1] = transformedVector[1]
                res[vertex * 3 + 2] = transformedVector[2]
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

        this.bindGroup = device.createBindGroup({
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
            }
        })
    }

    getRelevandVertexBuffer(): ArrayWithGPUBuffer<Float32Array> {
        const mode = modes[this.mode]
        switch (mode) {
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