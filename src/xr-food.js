import { feedingSide } from './pouches'
import { v, group, add } from './shapes'
import { foods, serving } from './food'
import * as T from 'three'

// 取物按两指的中点定位。手指真正松开前不重复取物，单手丢失也不影响托举手。
export function feeding(scene, env, pet, game, message) {
  const center = v(),
    mouth = v(),
    lastPin = v()
  const hands = [0, 1].map(() => {
    const root = group(scene)
    const item = serving(root)
    item.scale.setScalar(0.078)
    const halo = add(
      root,
      new T.Mesh(
        new T.TorusGeometry(0.029, 0.0016, 8, 40),
        new T.MeshBasicMaterial({
          color: 0xffda73,
          depthWrite: false,
          transparent: true,
          opacity: 0.9,
        }),
      ),
    )
    halo.rotation.x = -Math.PI / 2
    halo.visible = false
    root.visible = false
    return { root, item, halo }
  })
  let owner = null,
    kind = ''
  function clear() {
    if (owner) game.supplies.release()
    owner = null
    kind = ''
    for (const h of hands) h.root.visible = false
    document.body.dataset.pickup = ''
  }
  function start(inputs) {
    for (const h of hands) h.root.visible = false
    if (owner && !inputs.includes(owner)) clear()
  }
  function update(input, i, hand, g, pressed, now, allowed) {
    if (!input.hand) return false
    const { root, item, halo } = hands[i]
    const pin = hand.pin
    const tracked = hand.tracked && Number.isFinite(hand.gap)
    if (owner === input) {
      if (!tracked) {
        g.missing ??= now
        if (now - g.missing > 320) clear()
        return true
      }
      g.missing = null
      if (!allowed) {
        clear()
        return true
      }
      root.visible = true
      root.position.copy(pin)
      game.offerPosition?.(pin)
      item.show(kind)
      halo.visible = false
      const d = pet.mouth.getWorldPosition(mouth).distanceTo(pin)
      if (d < (kind === 'water' ? 0.053 : 0.046)) {
        g.fedAt = now
        const accepted = game.act(kind, true, null, feedingSide(pet, pin))
        message(
          accepted === false
            ? '这会儿不想吃啦'
            : kind === 'water'
              ? '咕嘟，喝一小口'
              : '接住了' + foods[kind],
          850,
        )
        clear()
        g.hover = null
      } else if (!g.pinch.down) {
        const placed = game.supplies.place(env.world.worldToLocal(lastPin.clone()))
        clear()
        message(placed ? '放在这里啦' : '已放回食物', 700)
      } else lastPin.copy(pin)
      return true
    }
    if (owner || !tracked || !allowed) return false
    let closest = null,
      distance = Infinity
    for (const p of env.pantry) {
      if (!game.supplies.free(p)) continue
      p.center.getWorldPosition(center)
      const d = pin.distanceTo(center)
      if (d < distance && d < (p.id === 'feed' ? 0.053 : 0.043)) {
        closest = p
        distance = d
      }
    }
    if (!closest) return false
    root.visible = true
    closest.center.getWorldPosition(root.position)
    item.show(null)
    halo.visible = true
    if (pressed) {
      owner = input
      kind = closest.id
      lastPin.copy(pin)
      game.supplies.take(closest)
      g.missing = null
      g.hover = null
      document.body.dataset.pickup = kind
      message('捏住' + foods[kind] + '，放到垫子上或送到嘴边', 2400)
      root.position.copy(pin)
      game.offerPosition?.(pin)
      item.show(kind)
      halo.visible = false
    }
    return true
  }
  return {
    clear,
    start,
    update,
    get busy() {
      return !!owner
    },
  }
}
