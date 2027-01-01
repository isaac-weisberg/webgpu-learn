import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer.js"
import { CameraControler } from "./CameraControler.js"
import { type Vector3 } from "./math.js"
import mvpHighlightedVertexShaderUrl from './mvpHighlightedVertexShader.wgsl?url'

interface MVPHighlightedVertexRendererParams {
    cameraController: CameraControler
    device: GPUDevice
    colorAttachementFormat: GPUTextureFormat
    depthStencilFormat: GPUTextureFormat
    vpArrayBuffer: ArrayWithGPUBuffer<Float32Array>
    resolutionBuffer: ArrayWithGPUBuffer<Float32Array>
}

export class MVPHighlightedVertexRenderer {
    didSetup = false
    params: MVPHighlightedVertexRendererParams
    initialized?: {
        pointsInstances: ArrayWithGPUBuffer<Float32Array>
        pipeline: GPURenderPipeline
        vertexBindGroup: GPUBindGroup
    }

    constructor(params: MVPHighlightedVertexRendererParams) {
        this.params = params
    }

    async setup() {
        if (this.didSetup) return
        this.didSetup = true
        const device = this.params.device

        console.log("ASDF", mvpHighlightedVertexShaderUrl)
        const shaderRes = await fetch(mvpHighlightedVertexShaderUrl)
        const shaderText = await shaderRes.text()
        const shaderModule = this.params.device.createShaderModule({
            label: 'MVPHighlightedVertexRenderer shader module',
            code: shaderText,
        })

        const pointsInstances = new ArrayWithGPUBuffer(Float32Array, {
            device,
            label: 'mpHighVer-pointsInstances',
            vals: [0, 0, 0, 0, 0, 0], // need at least 4 vals for storage binding
            usage: GPUBufferUsage.STORAGE,
        })

        const pipeline = this.params.device.createRenderPipeline({
            label: 'MVPHighlightedVertexRenderer',
            depthStencil: {
                format: this.params.depthStencilFormat,
                depthCompare: 'always',
                depthWriteEnabled: false,
            },
            layout: 'auto',
            fragment: {
                module: shaderModule,
                entryPoint: "fragmentMain",
                targets: [{
                    format: this.params.colorAttachementFormat,
                }]
            },
            multisample: {
                alphaToCoverageEnabled: true,
                count: 4,
            },
            vertex: {
                entryPoint: 'vertexMain',
                module: shaderModule,
                buffers: []
            }
        })

        const vertexBindGroup = device.createBindGroup({
            entries: [ 
                {
                    binding: 0,
                    resource: this.params.vpArrayBuffer.buffer,
                },
                {
                    binding: 1,
                    resource: pointsInstances.buffer,
                },
                {
                    binding: 2,
                    resource: this.params.resolutionBuffer.buffer,
                }
                
            ],
            layout: pipeline.getBindGroupLayout(0),
        })

        this.initialized = {
            pipeline,
            pointsInstances,
            vertexBindGroup,
        }
    }

    updateHighlightedVertex(pos: Vector3) {
        const initialized = this.initialized
        if (!initialized) return

        initialized.pointsInstances.array[0] = pos[0]
        initialized.pointsInstances.array[1] = pos[1]
        initialized.pointsInstances.array[2] = pos[2]
        initialized.pointsInstances.dirty = true
        initialized.pointsInstances.flushIfNeeded()
    }

    encodeDraw(pass: GPURenderPassEncoder) {
        const initialized = this.initialized
        if (!initialized) return

        pass.setPipeline(initialized.pipeline)
        pass.setBindGroup(0, initialized.vertexBindGroup)
        pass.draw(6, 1)
    }
}