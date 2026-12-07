export class Input {
  constructor () {
    this.keys = new Set()
    this.pointerKeys = new Map()
    this.throttle = 0
    this.brake = 0
    this.steer = 0
    this.nitro = false
    this.steerTarget = 0
    this.enabled = true

    this.buttons = {
      left: document.getElementById('btn-left'),
      right: document.getElementById('btn-right'),
      throttle: document.getElementById('btn-throttle'),
      brake: document.getElementById('btn-brake'),
      nitro: document.getElementById('btn-nitro')
    }

    const bind = (el, key) => {
      if (!el) return
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        el.setPointerCapture?.(e.pointerId)
        this.pointerKeys.set(e.pointerId, key)
        el.classList.add('pressed')
      })
      const release = (e) => {
        if (this.pointerKeys.get(e.pointerId) === key) {
          this.pointerKeys.delete(e.pointerId)
          el.classList.remove('pressed')
        }
      }
      el.addEventListener('pointerup', release)
      el.addEventListener('pointercancel', release)
      el.addEventListener('lostpointercapture', release)
      el.addEventListener('contextmenu', (e) => e.preventDefault())
    }

    bind(this.buttons.left, 'left')
    bind(this.buttons.right, 'right')
    bind(this.buttons.throttle, 'throttle')
    bind(this.buttons.brake, 'brake')
    bind(this.buttons.nitro, 'nitro')

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
      this.keys.add(e.code)
    }, { passive: false })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.pointerKeys.clear()
      Object.values(this.buttons).forEach(b => b?.classList.remove('pressed'))
    })
  }

  reset () {
    this.throttle = 0
    this.brake = 0
    this.steer = 0
    this.steerTarget = 0
    this.nitro = false
    this.keys.clear()
    this.pointerKeys.clear()
    Object.values(this.buttons).forEach(b => b?.classList.remove('pressed'))
  }

  update (dt) {
    if (!this.enabled) {
      this.throttle = 0
      this.brake = 0
      this.steer = 0
      this.nitro = false
      return
    }
    const touch = new Set(this.pointerKeys.values())
    const k = this.keys
    const left = touch.has('left') || k.has('KeyA') || k.has('ArrowLeft')
    const right = touch.has('right') || k.has('KeyD') || k.has('ArrowRight')
    const gas = touch.has('throttle') || k.has('KeyW') || k.has('ArrowUp')
    const brake = touch.has('brake') || k.has('KeyS') || k.has('ArrowDown') || k.has('Space')
    const nitro = touch.has('nitro') || k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyN')

    this.steerTarget = (right ? 1 : 0) - (left ? 1 : 0)
    const steerSpeed = Math.abs(this.steerTarget) > 0 ? 7.5 : 9.5
    this.steer += (this.steerTarget - this.steer) * Math.min(1, dt * steerSpeed)

    const targetThrottle = gas ? 1 : 0
    const targetBrake = brake ? 1 : 0
    const accel = targetThrottle > this.throttle ? 5.5 : 7.5
    this.throttle += (targetThrottle - this.throttle) * Math.min(1, dt * accel)
    this.brake += (targetBrake - this.brake) * Math.min(1, dt * 9)
    this.nitro = nitro
  }
}
