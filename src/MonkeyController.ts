import { FixedLengthArray } from './FixedLengthArray.js'

interface Keys {
    up: boolean,
    left: boolean,
    down: boolean,
    right: boolean,
}

const keyMap: {[id:string]: keyof Keys} = {
    'ArrowUp': 'up',
    'ArrowDown': 'down',
    'ArrowLeft': 'left',
    'ArrowRight': 'right',
}

export class MonkeyController {
    hexagonsPositionVector: FixedLengthArray<number, 3> = [-0.35, 0.25, 0]
    zonePositionVector: FixedLengthArray<number, 3> = [0.25, -0.25, 0]

    lastTimestamp = document.timeline.currentTime as number
    willWantToRenderMore = false
    onWantRender = () => { }
    dirty = true
    keys: Keys = {
        up: false,
        left: false,
        down: false,
        right: false
    }

    constructor() {
        window.addEventListener('keydown', (event) => {
            this.handleKeydown(event)
        })
        window.addEventListener('keyup', (event) => {
            this.handleKeyup(event)
        })
    }

    update(timestamp: number) {
        this.interpolateToCurrentMoment(timestamp)
        this.willWantToRenderMore = (Object.values(this.keys).some(val => val))
    }

    interpolateToCurrentMoment(timestamp: number) {
        const deltaTime = timestamp - this.lastTimestamp

        const sens = 0.001

        let xMult = 0
        let yMult = 0
        if (this.keys.left) xMult -= 1
        if (this.keys.right) xMult += 1
        if (this.keys.up) yMult += 1
        if (this.keys.down) yMult -= 1

        const mag = Math.sqrt(Math.pow(xMult, 2) + Math.pow(yMult, 2))
        let xMultNorm: number
        let yMultNorm: number
        if (mag) {
            xMultNorm = xMult / mag
            yMultNorm = yMult / mag
        } else {
            xMultNorm = 0
            yMultNorm = 0
        }

        const deltaX = sens * deltaTime * xMultNorm
        const deltaY = sens * deltaTime * yMultNorm

        this.hexagonsPositionVector[0] += deltaX
        this.hexagonsPositionVector[1] += deltaY

        this.lastTimestamp = timestamp
    }

    handleKeydown(event: KeyboardEvent) {
        if (event.repeat) {
            return
        }
        const key = keyMap[event.code]
        if (key) {
            this.interpolateToCurrentMoment(document.timeline.currentTime as number)
            this.keys[key] = true
            this.onWantRender()
        }
    }

    handleKeyup(event: KeyboardEvent) {
        const key = keyMap[event.code]
        if (key) {
            this.interpolateToCurrentMoment(document.timeline.currentTime as number)
            this.keys[key] = false
            this.onWantRender()
        }
    }
}