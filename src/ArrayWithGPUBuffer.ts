export interface ArrayWithGPUBufferInput {
    label?: string, 
    device: GPUDevice, 
    vals: number[], 
    usage: GPUBufferUsageFlags
}

export interface ArrayWithGPUBufferArrayConstructor<T extends GPUAllowSharedBufferSource> {
    new(vals: number[]): T
}

export class ArrayWithGPUBuffer<ArrayType extends GPUAllowSharedBufferSource> {
    readonly array: ArrayType
    readonly buffer: GPUBuffer

    constructor(bufferType: ArrayWithGPUBufferArrayConstructor<ArrayType>, params: ArrayWithGPUBufferInput) {
        this.array = new bufferType(params.vals)
        this.buffer = params.device.createBuffer({
            label: params.label,
            size: this.array.byteLength,
            usage: params.usage | GPUBufferUsage.COPY_DST,
        })

        params.device.queue.writeBuffer(this.buffer, 0, this.array)
    }
}
