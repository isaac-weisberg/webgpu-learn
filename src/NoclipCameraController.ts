import { CameraControler } from "./CameraControler.js"
import { arrayEquals, degrees, normalizeDegrees, normalizeRads, QuaternionFromAxisAngle, QuatHamiltonProduct, rads, Vector3 } from "./math.js"

export class NoclipCameraController {
    readonly canvas: HTMLCanvasElement
    readonly cameraController: CameraControler
    wantToRenderMore: boolean = false
    onWantsRender: () => void = () => {}

    pos: Vector3 = [0, 0, 0]
    yAngle = 0 // i.e. angle around y axis
    xAngle = 0
    lastTimestamp = document.timeline.currentTime as number
    pointerLocked = false

    constructor(canvas: HTMLCanvasElement, cameraController: CameraControler) {
        this.canvas = canvas
        this.cameraController = cameraController

        this.canvas.addEventListener('click', () => {
            canvas.requestPointerLock({
                unadjustedMovement: true,
            })
        })

        const mouseMoveHandler = (ev: MouseEvent) => this.handleMouseMove(ev)

        document.addEventListener("pointerlockchange", (event) => {
            if (document.pointerLockElement === this.canvas) {
                document.addEventListener('mousemove', mouseMoveHandler)
            } else {
                document.removeEventListener('mousemove', mouseMoveHandler)
            }
        })
    }

    update(timestamp: number) {
        this.wantToRenderMore = false
        
        const yAngleRads = normalizeRads(rads(this.xAngle))
        const xAngleRads = normalizeRads(rads(this.yAngle))

        const yQuat = QuaternionFromAxisAngle([0, -1, 0], yAngleRads)
        const xQuat = QuaternionFromAxisAngle([1, 0, 0], xAngleRads)

        const quaternion = QuatHamiltonProduct(xQuat, yQuat)

        if (!arrayEquals(this.cameraController.orientation, quaternion)) {
            this.cameraController.orientation = quaternion
            this.cameraController.dirty = true
            this.wantToRenderMore = true
        }
    }

    handleMouseMove(event: MouseEvent) {
        const sens = 0.1

        // Remembering, xAngle stores rotation around x axis, yAngle - against y
        const yDelta = event.movementX * sens
        const xDelta = event.movementY * sens

        const newYAngle = this.yAngle - yDelta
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
}