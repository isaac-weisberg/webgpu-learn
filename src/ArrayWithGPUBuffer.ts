export interface ArrayWithGPUBufferInput {
    label?: string, 
    device: GPUDevice, 
    vals?: number[],
    numberOfVals?: number, 
    usage: GPUBufferUsageFlags
}

export interface ArrayWithGPUBufferArrayConstructor<T extends NumericTypedArray> {
    new(vals: number[] | number): T
}
type NumericTypedArray = Uint16Array | Float32Array;

export class ArrayWithGPUBuffer<ArrayType extends NumericTypedArray> {
    readonly device: GPUDevice
    readonly array: ArrayType
    readonly buffer: GPUBuffer
    dirty: boolean

    constructor(bufferType: ArrayWithGPUBufferArrayConstructor<ArrayType>, params: ArrayWithGPUBufferInput) {
        this.device = params.device
        if (params.vals) {
            this.array = new bufferType(params.vals)
            this.dirty = true
        } else if ((params.numberOfVals || 0) > 0) {
            this.array = new bufferType(params.numberOfVals!)
            this.dirty = false
        } else {
            throw `attempting to create an empty ArrayWithGPUBuffer`
        }
        this.buffer = params.device.createBuffer({
            label: params.label,
            size: this.array.byteLength,
            usage: params.usage | GPUBufferUsage.COPY_DST,
        })
        this.flushIfNeeded()
    }

    flushIfNeeded() {
        if (this.dirty) {
            this.dirty = false
            this.device.queue.writeBuffer(this.buffer, 0, this.array)
        }
    }

    update(vals: number[], flush: boolean = true) {
        if (vals.length != this.array.length) {
            throw `trying to update a buffer of length ${this.array.length} with ${vals.length} values ${vals}`
        }

        let changed = false

        for (let i = 0; i < this.array.length; i++) {
            const before = this.array[i]
            const after = vals[i]
            this.array[i] = vals[i]
            if (!changed && before != after) {
                changed = true
            }
        }
        if (changed) {
            this.dirty = true
        }
        if (flush) {
            this.flushIfNeeded()
        }
    }
}
