import { animationTime } from "./animationTime.js"
import { CameraControler } from "./CameraControler.js"
import { arrayEquals, degrees, normalizeDegrees, normalizeRads, type Quaternion, QuaternionApplyToVector, QuaternionFromAxisAngle, QuatHamiltonProduct, rads, type Vector3, Vector3Add } from "./math.js"

interface Keys {
    up: boolean,
    left: boolean,
    slow: boolean,
    right: boolean,
    forward: boolean,
    backward: boolean,
}

const keyMap: {[id:string]: keyof Keys} = {
    'Space': 'up',
    'ShiftLeft': 'slow',
    'KeyA': 'left',
    'KeyD': 'right',
    'KeyW': 'forward',
    'KeyS': 'backward'
}

export class NoclipCameraController {
    readonly canvas: HTMLCanvasElement
    readonly cameraController: CameraControler
    wantToRenderMore: boolean = false
    onWantsRender: () => void = () => {}

    pos: Vector3 = [0, 0, 23]
    yAngle = 0 // i.e. angle around y axis
    xAngle = 0
    lastTimestamp = animationTime()
    keys: Keys = {
        up: false,
        slow: false,
        left: false,
        right: false,
        forward: false,
        backward: false,
    }

    constructor(canvas: HTMLCanvasElement, cameraController: CameraControler) {
        this.canvas = canvas
        this.cameraController = cameraController

        this.canvas.addEventListener('click', async () => {
            try {
                await canvas.requestPointerLock({
                    unadjustedMovement: true,
                })
            } catch {}
        })

        const mouseMoveHandler = (ev: MouseEvent) => this.handleMouseMove(ev)

        document.addEventListener("pointerlockchange", (event) => {
            if (document.pointerLockElement === this.canvas) {
                document.addEventListener('mousemove', mouseMoveHandler)
            } else {
                document.removeEventListener('mousemove', mouseMoveHandler)
            }
        })

        window.addEventListener('keydown', (event) => {
            this.handleKeydown(event)
        })
        window.addEventListener('keyup', (event) => {
            this.handleKeyup(event)
        })
    }

    update(timestamp: number) {
        this.interpolateToCurrentMoment(timestamp)

        const quaternion = this.getCurrentQuaternion()

        if (!arrayEquals(this.cameraController.orientation, quaternion)) {
            this.cameraController.orientation = Array.from(quaternion) as unknown as Quaternion
            this.cameraController.dirty = true
        }
        
        if (!arrayEquals(this.cameraController.pos, this.pos)) {
            this.cameraController.pos = Array.from(this.pos) as unknown as Vector3
            this.cameraController.dirty = true
        }

        this.wantToRenderMore = (Object.values(this.keys).some(val => val))
    }

    getCurrentQuaternion(): Quaternion {
        const yAngleRads = normalizeRads(rads(this.yAngle))
        const xAngleRads = normalizeRads(rads(this.xAngle))

        const yQuat = QuaternionFromAxisAngle([0, -1, 0], yAngleRads)
        const xQuat = QuaternionFromAxisAngle([1, 0, 0], xAngleRads)

        const quaternion = QuatHamiltonProduct(yQuat, xQuat)

        return quaternion
    }

    interpolateToCurrentMoment(timestamp: number) {
        const deltaTime = timestamp - this.lastTimestamp
        this.lastTimestamp = timestamp

        let sens = 0.1
        if (this.keys.slow) {
            sens = 0.001
        }

        let xMult = 0
        let yMult = 0
        let zMult = 0
        if (this.keys.left) xMult -= 1
        if (this.keys.right) xMult += 1
        if (this.keys.up) yMult += 1
        // if (this.keys.down) yMult -= 1 // alas, now shift is 'slow'
        if (this.keys.forward) zMult -= 1
        if (this.keys.backward) zMult += 1

        const mag = Math.hypot(xMult, yMult, zMult)
        let xMultNorm: number
        let yMultNorm: number
        let zMultNorm: number
        if (mag) {
            xMultNorm = xMult / mag
            yMultNorm = yMult / mag
            zMultNorm = zMult / mag
        } else {
            xMultNorm = 0
            yMultNorm = 0
            zMultNorm = 0
        }

        const inputVector = [xMultNorm, yMultNorm, zMultNorm]
        if (inputVector.every(member => member === 0)) {
            return
        }
        const vectorToRotate: Vector3 = [xMultNorm, 0, zMultNorm]
        
        const quaternion = this.getCurrentQuaternion()

        const inputRotated = QuaternionApplyToVector(vectorToRotate, quaternion)

        inputRotated[1] += yMultNorm
        
        const inputRotatedScaled = inputRotated.map(param => sens * deltaTime * param) as Vector3

        Vector3Add(this.pos, inputRotatedScaled)
    }

    handleMouseMove(event: MouseEvent) {
        this.interpolateToCurrentMoment(animationTime())

        const sens = 0.1

        // Remembering, xAngle stores rotation around x axis, yAngle - against y
        const yDelta = event.movementX * sens
        const xDelta = -event.movementY * sens

        const newYAngle = this.yAngle + yDelta
        const normalizedYDegrees = normalizeDegrees(newYAngle)
        this.yAngle = normalizedYDegrees

        const newXAngle = this.xAngle + xDelta
        const clampedXAngle = Math.min(90, Math.max(-90, newXAngle))
        this.xAngle = clampedXAngle

        if (!this.wantToRenderMore) {
            this.wantToRenderMore = true
            this.onWantsRender()
        }
    }

    handleKeydown(event: KeyboardEvent) {
        if (event.repeat) {
            return
        }
        const key = keyMap[event.code]
        if (key) {
            this.interpolateToCurrentMoment(animationTime())
            this.keys[key] = true
            this.onWantsRender()
        }
    }

    handleKeyup(event: KeyboardEvent) {
        const key = keyMap[event.code]
        if (key) {
            this.interpolateToCurrentMoment(animationTime())
            this.keys[key] = false
            this.onWantsRender()
        }
    }
}