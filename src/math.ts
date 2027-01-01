import { type FixedLengthArray } from "./FixedLengthArray.js"

export type Vector3 = FixedLengthArray<number, 3>
export type Vector4 = FixedLengthArray<number, 4>
// xyzw
export type Quaternion = FixedLengthArray<number, 4>

export function QuaternionIdentity(): Quaternion {
    return [0, 0, 0, 1]
}

export function arrayEquals<T>(lhs: T[], rhs: T[]): boolean {
    if (lhs === rhs) {
        return true
    }

    if (lhs.length != rhs.length) {
        return false
    }

    let foundUnequal = false
    for (let i = 0; i < lhs.length; i++) {
        if (!Object.is(lhs[i], rhs[i])) {
            foundUnequal = true
            break
        }
    }

    return !foundUnequal
}

export function QuaternionFromAxisAngle(axis: Vector3, angle: number): Quaternion {
    const magnitude = Math.hypot(...axis)
    if (magnitude > 0 == false) {
        throw 'fuck you quat from bad orientation vector'
    }
    const normalized = axis.map(dimension => dimension / magnitude)
    const halfAngle = angle / 2
    const cos = Math.cos(halfAngle), sin = Math.sin(halfAngle)

    return [
        normalized[0] * sin,
        normalized[1] * sin,
        normalized[2] * sin,
        cos,
    ]
}

export function QuaternionApplyToVector(v: Vector3, q: Quaternion): Vector3 {
    const [vx, vy, vz] = v
    const [qx, qy, qz, qw] = q

    const tx = 2 * (qy * vz - qz * vy)
    const ty = 2 * (qz * vx - qx * vz)
    const tz = 2 * (qx * vy - qy * vx)

    return [
        vx + qw * tx + (qy * tz - qz * ty),
        vy + qw * ty + (qz * tx - qx * tz),
        vz + qw * tz + (qx * ty - qy * tx)
    ]
}

export function Vector3Add(v1: Vector3, v2: Vector3): Vector3 {
    v1[0] += v2[0]
    v1[1] += v2[1]
    v1[2] += v2[2]
    return v1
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
    const result = Matrix4x4Identity()
    for (let col = 0; col < 4; col++) {
        for (let row = 0; row < 4; row++) {
            result[col * 4 + row] =
                m[0 * 4 + row] * n[col * 4 + 0] +
                m[1 * 4 + row] * n[col * 4 + 1] +
                m[2 * 4 + row] * n[col * 4 + 2] +
                m[3 * 4 + row] * n[col * 4 + 3]
        }
    }
    return result
}

export function mat4x4Apply(m: Matrix4x4, v: Vector4): Vector4 {
    const x = v[0]
    const y = v[1]
    const z = v[2]
    const w = v[3]

    return [
        m[0] * x + m[4] * y + m[8] * z + m[12] * w,
        m[1] * x + m[5] * y + m[9] * z + m[13] * w,
        m[2] * x + m[6] * y + m[10] * z + m[14] * w,
        m[3] * x + m[7] * y + m[11] * z + m[15] * w,
    ]
}

export function quatToMatrix(quaternion: Quaternion, translation: Vector3 = [0, 0, 0]): Matrix4x4 {
    let [x, y, z, w] = quaternion

    // normalize quaternion because it can be not a vector of length 1 for some reason
    // and having it have length one is -- important or something
    const len = Math.hypot(x, y, z, w)
    x /= len; y /= len; z /= len; w /= len

    // This just caches these calculations so we don't dupe code
    const x2 = x + x, y2 = y + y, z2 = z + z
    const xx = x * x2, xy = x * y2, xz = x * z2
    const yy = y * y2, yz = y * z2, zz = z * z2
    const wx = w * x2, wy = w * y2, wz = w * z2

    // looks like turning a quaternion into a 3x3 matrix ???
    // because it's normalized, there is no scale accidentally applied
    // What the fuck is this algorithm though, I have absolutely no fucking clue
    const rx = 1 - (yy + zz), ry = xy + wz, rz = xz - wy
    const ux = xy - wz, uy = 1 - (xx + zz), uz = yz + wx
    const bx = xz + wy, by = yz - wx, bz = 1 - (xx + yy)

    const [px, py, pz] = translation

    const res: Matrix4x4 = [
        // the 3x3 matrix that i mentioned, 
        rx,
        ux,
        bx,
        0,
        // col 2
        ry,
        uy,
        by,
        0,
        // col 3
        rz,
        uz,
        bz,
        0,
        // col 4
        // and this is our camera point being inverse translated by the rotated point (??) no fucking clue
        -(rx * px + ry * py + rz * pz),
        -(ux * px + uy * py + uz * pz),
        -(bx * px + by * py + bz * pz),
        1,
    ]
    return res
}

export function QuatHamiltonProduct(lhs: Quaternion, rhs: Quaternion): Quaternion {
    const [x1, y1, z1, w1] = lhs
    const [x2, y2, z2, w2] = rhs
    return [
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2
    ]
}

// copy-pasted from https://github.com/isaac-weisberg/drift-interp
export function normalizeRads(rads: number): number {
    const twoPi = 2 * Math.PI

    if (rads >= 0 && rads < twoPi) {
        return rads
    }

    const iterationsToSubtract = Math.floor(rads / twoPi)

    const newVal = rads - twoPi * iterationsToSubtract

    // Clanker says that code above breaks for extra small values 
    // and extra large values that will all cause newVal to become twoPi or a bit bigger
    return newVal >= twoPi || newVal === 0 ? 0 : newVal
}

export function normalizeDegrees(degrees: number): number {
    const twoPi = 360

    if (degrees >= 0 && degrees < twoPi) {
        return degrees
    }

    const iterationsToSubtract = Math.floor(degrees / twoPi)

    const newVal = degrees - twoPi * iterationsToSubtract

    // Clanker says that code above breaks for extra small values 
    // and extra large values that will all cause newVal to become twoPi or a bit bigger
    return newVal >= twoPi || newVal === 0 ? 0 : newVal
}

export function rads(degrees: number): number {
    return degrees * Math.PI / 180
}
export function degrees(rads: number): number {
    return rads * 180 / Math.PI
}
