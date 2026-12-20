import { FixedLengthArray } from "./FixedLengthArray";

export type Vector3 = FixedLengthArray<number, 3>

// Column-major btw
export type Matrix4x4 = FixedLengthArray<number, 16>
export function Matrix4x4Identity(): Matrix4x4 {
    return [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1,
    ]
}

export function translatingWorld(m: Matrix4x4, v: Vector3): Matrix4x4 {
    const copy = Array.from(m) as unknown as Matrix4x4
    translateWorld(copy, v)
    return copy
}

export function translateWorld(m: Matrix4x4, v: Vector3) {
    m[12 + 0] += v[0]
    m[12 + 1] += v[1]
    m[12 + 2] += v[2]
}
