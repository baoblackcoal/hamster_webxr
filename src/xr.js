import * as T from 'three'
import { $, panel, updateAudio } from './ui'
import { audio, toggle } from './audio'
import { serving, foods } from './food'
import { xrMenu } from './xr-menu'
import { metresPerUnit, platform, statusHeight } from './platform'
import { feeding } from './xr-food'
import { group, texture, v, add } from './shapes'
import { createHand } from './xr-hand'
import { Pinch } from './xr-pinch'
import { PalmOffer } from './xr-palm'
import { createPointer, inputRay } from './xr-pointer'

function label(parent, text, width, height) {
  const map = texture(512, Math.round((512 * height) / width), (ctx, w, h) => {
    ctx.fillStyle = '#fff5dd'
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, h * 0.4)
    ctx.fill()
    ctx.font = 'bold ' + Math.round(h * 0.51) + 'px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#61371f'
    ctx.fillText(text, w / 2, h * 0.525, w * 0.9)
  })
  const panel = add(
    parent,
    new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    ),
  )
  panel.renderOrder = 15
  return panel
}

export function initXR({
  scene,
  world,
  camera,
  display,
  renderer,
  env,
  game,
  person,
  pet,
  resize,
}) {
  const xr = renderer.xr
  xr.setReferenceSpaceType('local')
  let session = null,
    hits = null,
    placed = false,
    holder = null,
    ready = false,
    near = false
  let lostAt = null,
    lastCommand = -Infinity
  const hands = [createHand(scene), createHand(scene)]
  const gestures = new Map()
  const ring = add(
    scene,
    new T.Mesh(
      new T.RingGeometry(0.022, 0.026, 48),
      new T.MeshBasicMaterial({
        color: 0x24edb1,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        side: T.DoubleSide,
      }),
    ),
  )
  ring.renderOrder = 29
  ring.visible = false
  let invited = null
  const status = label(world, '', 5.25, 0.65)
  status.name = 'care-status'
  status.visible = false
  status.material.depthTest = true
  status.renderOrder = 10
  status.position.set(0, statusHeight, platform.centerZ)
  const statusMaps = new Map()
  let notice = '',
    expires = 0
  function message(text, duration = 1250) {
    notice = text
    expires = performance.now() + duration
  }
  function setText(item, text) {
    if (item.userData.text === text) return
    if (!statusMaps.has(text)) {
      const tag = label(
        new T.Group(),
        text,
        item.geometry.parameters.width,
        item.geometry.parameters.height,
      )
      statusMaps.set(text, tag.material.map)
      tag.geometry.dispose()
      tag.material.dispose()
    }
    item.material.map = statusMaps.get(text)
    item.userData.text = text
  }
  function gesture(input) {
    if (!gestures.has(input))
      gestures.set(input, {
        pinch: new Pinch(),
        offer: new PalmOffer(),
        hover: null,
        hoverTime: 0,
        poke: null,
      })
    return gestures.get(input)
  }
  const cursor = group(scene)
  const target = add(
    cursor,
    new T.Mesh(
      new T.RingGeometry(0.075, 0.08, 48),
      new T.MeshBasicMaterial({ color: 0xffce78, side: T.DoubleSide }),
    ),
  )
  target.rotation.x = -Math.PI / 2
  const footprint = new T.Mesh(
    new T.RingGeometry(0.987, 1, 128),
    new T.MeshBasicMaterial({
      color: 0x9bfce0,
      transparent: true,
      opacity: 0.82,
      side: T.DoubleSide,
    }),
  )
  footprint.name = 'platform-preview'
  footprint.rotation.x = -Math.PI / 2
  footprint.scale.set(platform.radiusX * metresPerUnit, platform.radiusZ * metresPerUnit, 1)
  footprint.position.z = platform.centerZ * metresPerUnit
  cursor.add(footprint)
  const hint = label(cursor, '约 110 × 96 厘米 · 捏合放置', 0.43, 0.046)
  hint.position.y = 0.075
  cursor.visible = false
  const board = xrMenu(scene, world, display)
  const menu = board.panel
  let grab = null
  const dragRay = new T.Raycaster()
  const localPin = v()
  const food = feeding(scene, env, pet, game, message)
  const sleepTag = label(scene, 'Z z z', 0.062, 0.025)
  sleepTag.renderOrder = 11
  sleepTag.visible = false
  const eye = v()
  const lastEye = v()
  const menuEye = v(),
    projected = v()
  // 将提示中心沿视线投到菜单平面，面板挪到正前方时让文字避开按钮。
  function alignStatus() {
    menu.worldToLocal(menuEye.copy(eye))
    const halfWidth = (2.625 * world.scale.x) / menu.scale.x
    const halfHeight = (0.325 * world.scale.y) / menu.scale.y
    for (const x of [0, 3.1, -3.1]) {
      projected.set(x, status.position.y, status.position.z)
      menu.worldToLocal(world.localToWorld(projected))
      const t = menuEye.z / (menuEye.z - projected.z)
      if (t <= 0) break
      projected.lerpVectors(menuEye, projected, t)
      if (
        Math.abs(projected.x) > 0.16 + halfWidth * t ||
        Math.abs(projected.y) > 0.14 + halfHeight * t
      ) {
        status.position.x = x
        return
      }
    }
    status.position.x = 0
  }
  let movingUntil = 0,
    viewerNear = false
  const matTop = env.rug.material
  const matBelow = matTop.clone()
  matBelow.transparent = true
  matBelow.opacity = 0.14
  matBelow.depthWrite = false
  // 小屋和垫子始终固定在放置点。只让提示牌朝向头显。
  function faceViewer(viewer, now) {
    eye.copy(viewer.transform.position)
    // 蹲下或迈步时手会随身体越过按钮，避免把经过当作主动按下。
    if (eye.distanceTo(lastEye) > 0.012) {
      lastEye.copy(eye)
      movingUntil = now + 160
    }
    alignStatus()
    status.lookAt(eye)
    // 世界坐标以米为单位。靠近和退开的距离分开，头部微晃不会反复触发。
    const distance = eye.distanceTo(pet.head.getWorldPosition(petCenter))
    if (distance > 0.65) viewerNear = false
    if (!viewerNear && distance < 0.52) {
      viewerNear = true
      game.approach()
    }
    world.worldToLocal(eye)
    // 低于垫面时，避免不透明的底板挡住仓鼠。上表面本身只从上方可见。
    env.rug.material = eye.y >= 0 ? matTop : matBelow
  }
  const rays = new T.Raycaster()
  rays.params.Line.threshold = 0.001
  const pointer = [createPointer(scene), createPointer(scene)]
  // 1、2 层由 WebXR 左右眼保留。界面只对玩家可见，不进入栗子的双眼或模型图像。
  if (display) {
    camera.layers.enable(3)
    rays.layers.enable(3)
    dragRay.layers.enable(3)
    for (const ui of [
      display.panel,
      menu,
      status,
      ring,
      sleepTag,
      cursor,
      ...pointer,
      ...hands.map((h) => h.marker),
    ])
      ui.traverse((o) => o.layers.set(3))
  }
  const targets = [
    pet.root,
    env.bowl,
    env.soil.root,
    ...env.pantry.map((p) => p.root),
    env.home,
    env.ride.base,
  ]
  const offered = serving(world)
  const follow = v()
  function restore() {
    document.body.classList.remove('immersive')
    hits?.cancel()
    hits = null
    ready = placed = near = false
    cursor.visible = menu.visible = offered.visible = status.visible = false
    for (const beam of pointer) beam.visible = false
    for (const hand of hands) hand.root.visible = false
    gestures.clear()
    grab = null
    board.reset()
    food.clear()
    sleepTag.visible = false
    invited = null
    ring.visible = false
    lostAt = null
    expires = 0
    lastCommand = -Infinity
    session = holder = null
    env.rug.material = matTop
    world.visible = person.g.visible = env.floor.visible = renderer.shadowMap.enabled = true
    world.position.set(0, 0, 0)
    world.scale.setScalar(1)
    world.rotation.set(0, 0, 0)
    pet.pivot.position.set(0, 0, 0)
    game.reset()
    $('mr').disabled = false
    requestAnimationFrame(resize)
  }
  function point(frame, input, beam, start) {
    if (!inputRay(frame, input, xr.getReferenceSpace(), rays.ray)) return
    if (!placed) return
    const button = board.point(rays, beam, start)
    if (button || input.hand || beam?.visible) return button
    // 手柄仍可直接选择场景物件，但不绘制指向场景的光束。
    const hit = rays.intersectObjects(targets, true).find(({ object }) => {
      for (let n = object; n; n = n.parent) if (!n.visible) return false
      return object.isMesh && !object.material.transparent
    })
    for (let node = hit?.object; node; node = node.parent) {
      if (node === pet.root) return 'pet'
      if (node === env.bowl) return 'feed'
      if (node === env.soil.root) return 'soil'
      if (node === env.home) return 'sleep'
      if (node === env.ride.base) return 'wheel'
      const snack = env.pantry.find((p) => p.root === node)
      if (snack) return snack.id
    }
  }
  function command(input, action) {
    const now = performance.now()
    if (!ready || now - lastCommand < 180) return false
    lastCommand = now
    if (!placed) {
      world.position.copy(cursor.position)
      world.rotation.y = cursor.rotation.y
      world.visible = placed = menu.visible = status.visible = true
      cursor.visible = false
      game.reset()
      viewerNear = false
      game.approach()
      message(
        input.hand
          ? board.garden
            ? '左右手都可掌心向上邀请栗子'
            : '抬头看菜单，掌心朝上邀请栗子'
          : '抬头看菜单，瞄准栗子轻抚',
        3000,
      )
      return
    }
    if (grab || board.moving) return
    const timerMessage = display?.adjustTimer(action)
    if (timerMessage) {
      message(timerMessage)
      return
    }
    if (action === 'music' || action === 'sound') {
      toggle(action)
      updateAudio()
      message((action === 'sound' ? '音效' : '音乐') + (audio[action] ? '已开启' : '已关闭'))
      return
    }
    if (action === 'drag') return
    if (foods[action] && !game.supplies.available(action)) {
      if (game.supplies.labels[action] === '已用完') {
        const added = game.act('refill-' + action)
        message(
          added?.length
            ? action === 'water'
              ? '水杯已倒满'
              : foods[action] + ' +' + added.length + '，已补好'
            : '正在补给',
        )
      } else message(foods[action] + ' · ' + game.supplies.labels[action])
      return
    }
    if (action === 'soil') {
      game.act('soil')
      message(env.soil.filling ? '添上新土啦' : '到盆里刨一刨')
      return
    }
    if (stateHolds(input) && !action) action = 'hold'
    if (action === 'reposition') {
      board.reset()
      invited = null
      ring.visible = false
      food.clear()
      sleepTag.visible = false
      grab = null
      menu.visible = world.visible = placed = ready = false
      holder = null
      near = false
      game.reset()
      return
    }
    if (action === 'end') {
      session.end()
      return
    }
    if (game.mode === 'hold') {
      if (action === 'hold') {
        invited = null
        food.clear()
        game.act('hold')
        message('正在放回垫子')
      } else if (game.settled && (foods[action] || action === 'pet' || action === 'sleep')) {
        game.act(action)
        expires = 0
      } else message(game.settled ? '先放下栗子再去跑轮' : '请等栗子跳上掌心')
      return
    }
    if (!action) {
      message('指向照护菜单，或靠近食物捏取')
      return
    }
    holder = input
    invited = null
    lostAt = null
    const waking = game.sleeping && (action === 'sleep' || action === 'pet')
    if (game.act(action) === false) {
      holder = null
      expires = 0
      return false
    }
    if (waking) message('栗子醒啦')
    else if (action === 'hold') message('栗子正向你走来')
    else expires = 0
  }
  function select(e) {
    if (!ready || !session) return
    const g = gesture(e.inputSource),
      now = performance.now()
    if (board.moving || grab || g.handling || !g.pinch.native(now)) return
    const aimed = point(e.frame, e.inputSource)
    command(e.inputSource, g.poke || aimed || (now - g.hoverTime < 150 ? g.hover : null))
  }
  const petCenter = v()
  function processInput(frame, ref, input, i, now) {
    const beam = pointer[i],
      hand = hands[i],
      g = gesture(input)
    hand.update(frame, input, ref)
    const tip = hand.joints['index-finger-tip']
    const start = input.hand
      ? hand.gap < 0.045
        ? hand.pin
        : tip
      : hand.root.visible
        ? hand.pin
        : undefined
    const pressed = g.pinch.sample(hand.gap, input.gamepad?.buttons?.[0]?.value || 0, now)
    const offering = placed && input.hand && g.offer.sample(hand, now)
    const tracked = hand.tracked && Number.isFinite(hand.gap)
    const pin = tracked ? hand.pin : null
    if (placed && grab?.input === input) {
      if (!g.pinch.down || now - grab.last > 350) {
        game.drop({ cancel: now - grab.last > 350, tap: now - grab.since < 600 })
        if (game.mode === 'hold') holder = input
        grab = null
        lastCommand = now
      } else if (pin) {
        grab.last = now
        game.move(world.worldToLocal(localPin.copy(pin)).add(grab.offset))
      }
      return false
    }
    if (placed && !food.busy && !grab && !stateHolds(input) && (pressed || board.moving)) {
      const ray = inputRay(frame, input, ref, dragRay.ray) ? dragRay.ray : null
      const handle =
        (ray && board.point(dragRay) === 'drag') || (g.hover === 'drag' && now - g.hoverTime < 140)
      if (board.move(input, pressed, g.pinch.down, pin, ray, handle, now)) {
        g.poke = g.hover = null
        g.touched = true
        lastCommand = now
        return false
      }
    }
    const canPick =
      !grab && !board.moving && !stateHolds(input) && (game.mode !== 'hold' || game.settled)
    g.handling = placed && food.update(input, i, hand, g, pressed, now, canPick)
    if (g.handling) {
      g.poke = null
      return false
    }
    const aimed =
      offering || (input.hand && !hand.tracked) ? null : point(frame, input, beam, start)
    const poke = placed && input.hand && !offering && board.touch(tip, g.poke)
    const onPet =
      now - (g.fedAt ?? -Infinity) > 1100 &&
      placed &&
      tip &&
      input.hand &&
      !stateHolds(input) &&
      pet.surface.near(tip, near ? 0.019 : 0.01)
    if (
      pressed &&
      placed &&
      pin &&
      !stateHolds(input) &&
      !poke &&
      !grab &&
      !board.moving &&
      !offering &&
      (onPet || pet.surface.near(pin, 0.018))
    ) {
      if (!game.grab()) {
        g.hover = null
        return false
      }
      const offset = pet.pivot.position
        .clone()
        .add(pet.root.position)
        .sub(world.worldToLocal(localPin.copy(pin)))
      grab = { input, since: now, last: now, offset }
      holder = invited = null
      g.poke = g.hover = null
      expires = 0
      return false
    }
    if (pin && placed && !grab && !board.moving && !stateHolds(input) && !poke && !onPet) {
      const p = env.soil.root.worldToLocal(localPin.copy(pin))
      if (Math.hypot(p.x, p.z) < 1.08 && p.y > 0 && p.y < 1.14) {
        if (pressed) command(input, 'soil')
        else if (!g.pinch.down) message(env.soil.full ? '捏合邀请栗子刨土' : '捏合给土盆添土', 250)
        return false
      }
    }
    const action =
      poke || aimed || (onPet ? (game.sleeping || game.settled ? 'pet' : 'hold') : null)
    if (action) {
      g.hover = action
      g.hoverTime = now
    }
    if (hand.root.visible && Number.isFinite(hand.gap) && hand.gap < 0.055) {
      const mark = hand.marker
      mark.visible = true
      const view = frame.getViewerPose(ref)
      if (view) mark.quaternion.copy(view.transform.orientation)
      mark.material.color.set(g.pinch.down ? 0x16e69d : 0xffb23c)
      mark.scale.setScalar(g.pinch.down ? 0.81 : 1.18)
    }

    // 走动时指尖可能扫过面板。移位和退出需要停留确认，捏合仍即时响应。
    if (poke !== g.poke) {
      g.touchAt = now
      g.touched = false
    }
    if (poke && now < movingUntil) g.touched = true
    const confirm = poke === 'end' || poke === 'reposition'
    if (pressed) {
      g.touched = true
      command(input, action || (now - g.hoverTime < 160 ? g.hover : null))
    } else if (
      poke &&
      !g.touched &&
      !g.pinch.down &&
      !stateHolds(input) &&
      now - g.touchAt >= (confirm ? 420 : 65)
    ) {
      g.touched = true
      command(input, poke)
    }
    g.poke = poke
    if (!placed) return false
    if ((poke || aimed) && !offering) board.highlight(poke || aimed, g.pinch.down)
    if (input.hand && tip && game.mode === 'idle') {
      const relative = world.worldToLocal(v().copy(tip))
      if (relative.length() < 4) game.interest(relative.x / 2, (1.4 - relative.y) / 1.5)
    }
    return onPet && !poke && !aimed && !g.pinch.down && !stateHolds(input) && !offering
  }
  function inviteFromPalm(inputs, viewer, now, state) {
    const holding = game.mode === 'hold'
    const canInvite =
      !holding &&
      state.mood !== '生气' &&
      !food.busy &&
      !board.moving &&
      !grab &&
      !invited &&
      game.mode !== 'sleep' &&
      (game.mode === 'idle' || game.natural || game.mode === 'pet') &&
      now - lastCommand > 320 &&
      now >= movingUntil
    let choice = null
    for (const [i, input] of inputs.entries()) {
      if (!input.hand) continue
      const { offer, pinch } = gesture(input)
      if (holding && offer.open) offer.locked = true
      const progress = offer.progress(hands[i].palm, now, canInvite && !pinch.down)
      if (progress > 0 && (!choice || progress > choice.progress))
        choice = { input, progress, palm: hands[i].palm }
    }
    if (invited && holding) {
      const offer = gestures.get(invited)?.offer
      if (state.onHand) invited = null
      else if (offer && !offer.open && now - offer.closedAt > 320) {
        invited = null
        game.act('hold')
        message('收回手了，栗子先回垫子')
      }
    }
    if (!choice) return false
    ring.visible = true
    ring.position.copy(choice.palm)
    ring.position.y += 0.023
    ring.quaternion.copy(viewer.transform.orientation)
    ring.geometry.setDrawRange(0, Math.ceil(choice.progress * 48) * 6)
    if (choice.progress === 1) {
      const accepted = command(choice.input, 'hold')
      if (accepted !== false) invited = choice.input
      for (const g of gestures.values()) if (g.offer.open) g.offer.locked = true
    }
    return true
  }
  function stateHolds(input) {
    return game.mode === 'hold' && input === holder
  }
  $('mr').onclick = async () => {
    if (session) return
    $('mr').disabled = true
    try {
      if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-ar'))) {
        $('mr').disabled = false
        panel(
          '进入混合现实',
          '请在支持 WebXR 混合现实的头显浏览器里打开此页，并允许空间追踪。',
          '看向桌面，按扳机或捏合放置小屋。指向照护菜单捏合选择。手心朝上可邀请栗子，空闲手捏取食物送到嘴边。',
        )
        return
      }
      session = await navigator.xr.requestSession('immersive-ar', {
        optionalFeatures: ['hit-test', 'hand-tracking', 'local-floor'],
      })
      document.body.classList.add('immersive')
      session.addEventListener('end', restore, { once: true })
      session.addEventListener('select', select)
      world.visible = env.floor.visible = person.g.visible = renderer.shadowMap.enabled = false
      world.scale.setScalar(metresPerUnit)
      await xr.setSession(session)
      if (session?.requestHitTestSource) {
        const current = session
        try {
          const space = await current.requestReferenceSpace('viewer')
          const source = await current.requestHitTestSource({ space })
          if (session === current) hits = source
        } catch {
          /* 没有平面检测时保留视线前方的放置环。 */
        }
      }
    } catch {
      if (session) await session.end().catch(restore)
      else restore()
      panel('未能启动 MR', '请检查浏览器的空间追踪权限，也可以继续在网页里陪栗子玩。')
    }
  }
  function update(frame, state) {
    ring.visible = sleepTag.visible = false
    const ref = xr.getReferenceSpace()
    for (const beam of pointer) beam.visible = false
    for (const hand of hands) hand.root.visible = false
    if (!ref || !session) return
    const now = performance.now()
    // 某些设备把注视输入列在双手之前，优先分配实际手部或控制器。
    const sources = Array.from(session.inputSources)
    const tracked = sources.filter((s) => s.hand || s.targetRayMode === 'tracked-pointer')
    for (const src of gestures.keys()) if (!sources.includes(src)) gestures.delete(src)
    const inputs = []
    // 对每一侧优先选用实际可追踪的关节，避免手柄与手同时上报时挤掉另一只手。
    for (const side of ['left', 'right']) {
      const candidates = tracked.filter((s) => s.handedness === side)
      const hand = candidates.find((s) => {
        const joint = s.hand?.get('wrist')
        return joint && frame.getJointPose?.(joint, ref)
      })
      const input = hand || candidates.find((s) => !s.hand) || candidates[0]
      if (input) inputs.push(input)
    }
    if (!inputs.length) inputs.push(...(tracked.length ? tracked : sources).slice(0, 2))
    const hasHands = inputs.some((s) => s.hand)
    const hasTracking = inputs.length > 0
    const viewer = frame.getViewerPose(ref)
    if (!viewer) return
    if (!placed) {
      const { position, orientation } = viewer.transform
      const estimate = hits && frame.getHitTestResults(hits)[0]?.getPose(ref)
      const forward = v(0, 0, -1).applyQuaternion(orientation)
      const flat = estimate && v(0, 1, 0).applyQuaternion(estimate.transform.orientation).y > 0.88
      if (flat) cursor.position.copy(estimate.transform.position)
      else cursor.position.copy(position).addScaledVector(forward, 0.68).y -= 0.17
      cursor.rotation.y = Math.atan2(-forward.x, -forward.z)
      ready = cursor.visible = true
      setText(
        hint,
        !hasTracking
          ? '请抬手或唤醒手柄'
          : hasHands
            ? '看向桌面，拇指食指捏合放置'
            : '看向桌面，按扳机放置',
      )
      for (let i = 0; i < inputs.length && !placed; i++) processInput(frame, ref, inputs[i], i, now)
      return
    }
    board.update(viewer, state, inputs)
    if (board.garden && game.mode === 'hold' && !holder)
      holder = inputs.find((i) => i.handedness === 'right') || inputs[0]
    faceViewer(viewer, now)
    if (grab && (!inputs.includes(grab.input) || game.mode !== 'carry')) {
      game.drop({ cancel: true })
      grab = null
    }
    world.updateMatrixWorld(true)
    food.start(inputs)
    pet.surface.update()
    let touching = false
    for (let i = 0; i < inputs.length && placed; i++) {
      if (processInput(frame, ref, inputs[i], i, now)) touching = true
    }
    if (!placed) return
    game.senseXR?.(
      viewer.transform.position,
      inputs.flatMap((input, i) => {
        const h = hands[i]
        if (!h.root.visible) return []
        return [h.palm, h.joints['index-finger-tip']].filter(Boolean)
      }),
    )
    const inviting = inviteFromPalm(inputs, viewer, now, state)

    if (
      touching &&
      !inviting &&
      !near &&
      state.care !== 'feed' &&
      now >= movingUntil &&
      (game.mode === 'idle' || game.mode === 'sleep' || game.natural || game.settled) &&
      now - lastCommand > 300
    )
      game.act('pet')
    const help = hasHands
      ? Math.floor(now / 4800) % 2
        ? '捏住栗子，移到屋门口松手'
        : board.garden
          ? '左右手都可掌心向上邀请栗子'
          : '菜单选动作，捏食物送到嘴边'
      : '菜单选动作，按扳机确认'
    const holdText = hasHands ? '空手喂食或哄睡，托手捏合放下' : '照护菜单喂食或哄睡'
    setText(
      status,
      !hasTracking
        ? '追踪中断，请抬手或唤醒手柄'
        : inviting
          ? '掌心朝上，稍等一下'
          : state.travel
            ? state.travel
            : now < expires
              ? notice
              : state.mode === 'hold'
                ? state.care ||
                  state.handPose === 'nuzzle' ||
                  state.mood === '生气' ||
                  (state.companion && state.companion !== state.caption)
                  ? state.companion || state.caption
                  : holdText
                : state.companion ||
                  state.caption ||
                  (Math.floor(now / 3500) % 2 ? '栗子的心情 · ' + state.mood : help),
    )
    near = touching
    // 头显中由用户的掌心或控制器承托。追踪丢失时让栗子回垫子。
    offered.show(state.snack)
    if ((state.mode === 'hold' && game.mode === 'hold') || state.snack) {
      const hand = hands[inputs.indexOf(holder)]
      const space = holder?.gripSpace || holder?.targetRaySpace
      const grip = inputs.includes(holder) && space ? frame.getPose(space, ref) : null
      const modeled = hand?.root.visible && (hand.tracked || !holder.hand)
      const contact = modeled
        ? state.snack && (!holder.hand || Number.isFinite(hand.gap))
          ? hand.pin
          : hand.palm
        : holder?.hand
          ? null
          : grip?.transform.position
      if (contact) {
        lostAt = null
        const local = world.worldToLocal(v().copy(contact))
        local.y += modeled ? (state.snack ? 0 : 0.35) : 0.87
        // 手模型使用本帧的掌心。捧起时使用同一位置，抬手和起身时避免滞后。
        if (state.mode === 'hold') {
          follow.copy(local)
          game.hand(invited && !gestures.get(invited)?.offer.open ? null : local)
        } else follow.lerp(local, 0.32)
      } else if (state.mode === 'hold') {
        if (invited) game.hand(null)
        lostAt ??= now
        if (now - lostAt > 420) {
          invited = null
          game.disconnect()
          message('追踪中断，栗子回到垫子上')
          lostAt = Infinity
        }
      }
      if (state.onHand) {
        pet.pivot.position.copy(follow)
        pet.pivot.position.y -= state.lift
      }
      if (state.snack) offered.position.copy(follow).lerp(v(-0.57, 1.092, 0.77), state.reach)
    } else follow.set(0, 0, 0)
    if (state.onHand) pet.surface.update()
    for (let i = 0; i < inputs.length; i++) {
      hands[i].protect(pet.surface, inputs[i] === holder && state.onHand)
    }
    if (state.sleeping || state.mood === '生气') {
      setText(sleepTag, state.sleeping ? 'Z z z' : '生气啦')
      sleepTag.visible = true
      pet.head.getWorldPosition(sleepTag.position)
      sleepTag.position.y += 0.066 + Math.sin(now / 480) * 0.006
      sleepTag.position.x += 0.041
      sleepTag.quaternion.copy(viewer.transform.orientation)
    }
  }
  return { update }
}
