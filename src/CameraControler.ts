import { concating, Matrix4x4, Matrix4x4Identity, Vector3, Quaternion, QuaternionIdentity } from "./math.js"

export class CameraControler {
    aspectRatio: number = 1
    orientation: Quaternion = QuaternionIdentity()
    pos: Vector3 = [0, 0, 23]
    verticalFov = 30
    near = 0.05
    far = 1000
    vpMatrix: Matrix4x4 = Matrix4x4Identity()
    dirty = true

    constructor() {

    }

    rebuildVpMatrixIfNeeded() {
        if (this.dirty) {
            this.dirty = false

            const vertFovRad = this.verticalFov * Math.PI / 180

            const halfTan = Math.tan(vertFovRad * 0.5)
            
            if (halfTan == 0) {
                throw 'fuck you inverse half tan is 0'
            }
            const inverseHalfTan = halfTan ? 1 / halfTan : 1

            // the view matrix assembly is clanker copy-pasta, I don't understand quaternion math alas
            let [x, y, z, w] = this.orientation;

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
            const rx = 1 - (yy + zz), ry = xy + wz,       rz = xz - wy
            const ux = xy - wz,       uy = 1 - (xx + zz), uz = yz + wx
            const bx = xz + wy,       by = yz - wx,       bz = 1 - (xx + yy)

            const [px, py, pz] = this.pos

            const _view: Matrix4x4 = [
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

            const view: Matrix4x4 = [
                1,
                0,
                0,
                0,
                // col 2
                0,
                1,
                0,
                0,
                // col 3
                0,
                0,
                1,
                0,
                // col 4
                -px,
                -py,
                -pz,
                1
            ]

            // I don't understand projection neither
            // to discover:
            // why -1?
            // actually, I know why -1 - because of matrix multiplication - we need to copy the Z value of a vertex to the w value of clip space
            // why inverse Z requires these specific calculations around near/far
            const projection: Matrix4x4 = [
                // col 1
                inverseHalfTan * this.aspectRatio, 
                0, 
                0, 
                0,
                // col 2
                0,
                inverseHalfTan,
                0,
                0,
                // col 3
                0,
                0,
                this.near / (this.far - this.near),
                -1,
                // col 4
                0,
                0,
                this.near * this.far / (this.far - this.near),
                0
            ]

            // column-vectors is just a convention - this means my vectors are columns
            // and on paper matrix math they are supposed to be right most component
            // later in my shader I will transform * vertex
            // Overall transformation has to look like P*V*M*p
            // And to combine in this chain projection and view, I have to make projection lhs 
            // I could alternatively use convention pMVP, have my shader code do p * transform,
            // and here I would V * P - it would all lead to the identical result
            // The goal of these conventions is to start at point and apply whatever is nearest to it first
            // first it's model (i.e. world transform)
            // then view (i.e. inverse of the camera transform to represent the world relative to the camera)
            // then projection (i.e. non-affine distortion matrix that makes stuff far away more closer to 0,0)
            // And when I want to represent multiple of these transforms as a single transform, 
            // I just have to honor the convention 
            // If I do view * projection here btw, this is going to cause first projection then transformation relative to camera:
            // - My point gets projected into clip space against identity camera
            // - then imagine my camera is turned left by 90 degrees - this will cause my clip space to be rotated lol
            //      so we will looking into some part of clip space from the side
            //
            this.vpMatrix = concating(projection, view)
            // Clanker feedback:
            // - I forgot to mention that if I used pMVP, this would mean not only row vectors [0, 0, 0, 1],
            // but also tranposed to tranform; given translation vector T, but M matrix is
            // 1  0  0  0
            // 0  1  0  0
            // 0  0  1  0
            // Tx Ty Yz 1
            // Or, in column major [1, 0, 0, Tx, etc...]
        }
    }
}