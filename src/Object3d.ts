import { ArrayWithGPUBuffer } from "./ArrayWithGPUBuffer";

interface Mesh3d {
    vertices: ArrayWithGPUBuffer<Float32Array<ArrayBuffer>>,
    indices: ArrayWithGPUBuffer<Uint16Array<ArrayBuffer>>,
    uvs: ArrayWithGPUBuffer<Float32Array<ArrayBuffer>>,
}

class Object3d {
    mesh: Mesh3d
    modelTransform: ArrayWithGPUBuffer<Float32Array<ArrayBuffer>>

    constructor(
        mesh: Mesh3d,
        modelTransform: ArrayWithGPUBuffer<Float32Array<ArrayBuffer>>
    ) {
        this.mesh = mesh
        this.modelTransform = modelTransform
    }
}