import { gardenLife } from './garden/life'
import { gestures } from './garden/gestures'
import { Vector3 } from 'three'

// 首页也能用同一套拒绝和冷静动作，独立于网络和模型计时器。
export function homeReactions(game, pet, world) {
  const life = gardenLife(),
    motion = gestures(game, life)
  const { act, grab, update } = game
  function disturb(level) {
    if (life.disturb(level)) motion.protest()
    return life.upset > 0
  }
  game.act = (id, ...args) => {
    if (id.startsWith('refill-') || (id === 'hold' && game.mode === 'hold')) return act(id, ...args)
    if (!game.sleeping && (id === 'pet' || id === 'hold') && disturb(id === 'hold' ? 0.7 : 1))
      return false
    if (life.upset) return false
    return act(id, ...args)
  }
  game.grab = () => {
    if (life.upset) {
      disturb(1.8)
      return false
    }
    return grab()
  }
  const head = new Vector3(),
    local = new Vector3()
  game.senseXR = (_, points) => {
    world.worldToLocal(pet.head.getWorldPosition(head))
    let distance = 2,
      yaw = null
    for (const point of points) {
      world.worldToLocal(local.copy(point)).sub(head)
      if (local.length() < distance) {
        distance = local.length()
        yaw = Math.atan2(local.x, local.z)
      }
    }
    motion.aim(yaw)
  }
  let handled = false
  game.update = (dt, xr, mobile) => {
    if (!xr) motion.aim(null)
    if (life.upset) game.guide(0.5, false)
    const state = update(dt, xr, mobile)
    if (state.mood !== '生气') handled = false
    if (!handled && !life.upset && state.mode === 'idle' && state.mood === '生气') {
      handled = true
      disturb(6)
    }
    if (life.upset) handled = true
    life.tick(dt, state, 0)
    return state
  }
}
