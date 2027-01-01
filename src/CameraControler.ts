import { concating, type Matrix4x4, Matrix4x4Identity, type Vector3, type Quaternion, QuaternionIdentity, quatToMatrix } from "./math.js"

export class CameraControler {
    aspectRatio: number = 1
    orientation: Quaternion = QuaternionIdentity()
    pos: Vector3 = [0, 0, 23]
    verticalFov = 30
    near = 0.05
    far = 1000
    vpMatrix: Matrix4x4 = Matrix4x4Identity()
    viewMatrix: Matrix4x4 = Matrix4x4Identity()
    projectionMatrix: Matrix4x4 = Matrix4x4Identity()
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

            const view = quatToMatrix(this.orientation, this.pos)

            // I don't understand projection neither
            // to discover:
            // why -1?
            // actually, I know why -1 - because of matrix multiplication - we need to copy the Z value of a vertex to the w value of clip space
            //      and minus 1 specifically because we are in right handed coordinate space (z forward negative), \
            //      so stuff in front of camera has negative z, which will need to be flipped for NDC (z forward positive) 
            // why inverse Z requires these specific calculations around near/far
            /* okay, now I know why Z or inverse Z requires these specific calculations
            - if we were to linear range mapping, NDCz = (viewZ - n) / (f - n)
            - this could mean that we can make our m22 = (viewZ - n) / (f - n), m32 = 0
            - m22 will be multiplied by viewZ, clip space z will be divided by -viewZ - so they cancel out!
            - !! however, you can immediately see the problem - in this setup the projection matrix itself references viewZ of the vertex we are applying it to!
                This mean the vp matrix is not universal!
            - so instead we try to do better by using both m22 and m32 in a linear equation
            - NDCz = (m22 * viewZ + m32) / -viewZ
                    = -m22 + m32 / -viewZ
            - In order to express m22 and m32 in terms of n and f, to map from n and f to 1 and 0, we create a system of linear equations

            A = m22, B = m32
            1) -A + B / n = 1 (we put n and f without minus sign; these are supposed to be negative! but because w will be -viewZ, their negativity will come during divide)
            2) -A + B / f = 0

            Express A via B in 1:
            -A + B / n = 1
            -A = 1 - B / n
            A = B / n - 1

            Substitute A in 2:
            -A + B / f = 0
            -(B / n - 1) + B / f = 0
            -B / n + 1 + B / f = 0
            -B / n + B / f = -1
            (-Bf + Bn) / nf = -1
            B * (-f + n) / nf = -1
            B * (n - f) = -nf
            B = -nf / (n - f)
            B = nf / (f - n)
            
            Substitute B in 2:
            -A + B / f = 0
            -A + nf / (f - n) / f = 0
            -A + n / (f - n) = 0
            -A = -n / (f - n)
            A = n / (f - n)

            */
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

            this.projectionMatrix = projection
            this.viewMatrix = view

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