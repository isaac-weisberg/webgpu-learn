import { CameraControler } from "./CameraControler.js"
import { arrayEquals, degrees, normalizeRads, QuaternionFromAxisAngle, QuatHamiltonProduct, rads, Vector3 } from "./math.js"

export class NoclipCameraController {
    readonly cameraController: CameraControler
    wantToRenderMore: boolean = false
    onWantsRender: () => void = () => {}

    pos: Vector3 = [0, 0, 0]
    yAngle = 0 // i.e. around y axis
    xAngle = 0
    lastTimestamp = document.timeline.currentTime as number

    constructor(cameraController: CameraControler) {
        this.cameraController = cameraController
    }

    update(timestamp: number) {
        this.wantToRenderMore = false
        // return
        const yAngle = 10
        const xAngle = 10
        const clampedXAngle = Math.min(90, Math.max(-90, xAngle))

        const yAngleRads = normalizeRads(rads(yAngle))
        const xAngleRads = normalizeRads(rads(clampedXAngle))

        this.yAngle = degrees(yAngleRads)
        this.xAngle = degrees(xAngleRads)

        const xQuat = QuaternionFromAxisAngle([1, 0, 0], xAngleRads)
        const yQuat = QuaternionFromAxisAngle([0, -1, 0], yAngleRads)

        const quaternion = QuatHamiltonProduct(xQuat, yQuat)
        if (!arrayEquals(this.cameraController.orientation, quaternion)) {
            this.cameraController.orientation = quaternion
            this.cameraController.dirty = true
            this.wantToRenderMore = true
        }
    }
}