import * as T from 'three'
export function illuminate(scene) {
  scene.add(new T.HemisphereLight(0xfff7ec, 0xffd2bc, 2.018))
  const key = new T.DirectionalLight(0xfff0da, 2.065)
  key.position.set(-4, 8, 5)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, {
    left: -7,
    right: 7,
    top: 7,
    bottom: -7,
    near: 0.1,
    far: 30,
  })
  key.shadow.normalBias = 0.014
  key.shadow.bias = -0.00037
  key.shadow.radius = 4
  scene.add(key, key.target)
  const rim = new T.DirectionalLight(0xffebbe, 2.611)
  rim.position.set(3, 4, -6)
  scene.add(rim, rim.target)
}
