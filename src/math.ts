import { FixedLengthArray } from "./FixedLengthArray.js";

export type Vector3 = FixedLengthArray<number, 3>
// xyzw
export type Quaternion = FixedLengthArray<number, 4>

export function QuaternionIdentity(): Quaternion {
    return [0, 0, 0, 1]
}

// Column-major btw
export const Matrix4x4L = 16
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

export function translateWorld(m: Matrix4x4, v: Vector3): Matrix4x4 {
    m[12 + 0] += v[0]
    m[12 + 1] += v[1]
    m[12 + 2] += v[2]
    return m
}

export function concating(m: Matrix4x4, n: Matrix4x4): Matrix4x4 {
    const copy = Array.from(m) as unknown as Matrix4x4
    concat(copy, n)
    return copy
}

export function concat(m: Matrix4x4, n: Matrix4x4): Matrix4x4 {
    for (let col = 0; col < 4; col++) {
        for (let row = 0; row < 4; row++) {
            m[col * 4 + row] =
                m[0 * 4 + row] * n[col * 4 + 0] +
                m[1 * 4 + row] * n[col * 4 + 1] +
                m[2 * 4 + row] * n[col * 4 + 2] +
                m[3 * 4 + row] * n[col * 4 + 3]
        }
    }
    return m
}