import * as T from 'three'

// 网页使用场景深度做景深，双眼相机和 XR 仍以原分辨率直接渲染。
export function lens(renderer, scene, pet) {
  const rt = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    samples: 2,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  rt.texture.generateMipmaps = true
  const uniforms = {
    sleep: { value: 0 },
    color: { value: rt.texture },
    depth: { value: rt.depthTexture },
    pixel: { value: new T.Vector2() },
    focus: { value: 0 },
    aperture: { value: 0 },
    planes: { value: new T.Vector2() },
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 p;
    void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 p;
    uniform sampler2D color, depth;
    uniform vec2 pixel,planes;
    uniform float focus,aperture,sleep;
    float distanceAt(vec2 uv){
      float d=texture2D(depth,uv).r;
      return planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
    }
    void main(){
      vec4 c=texture2D(color,p);
      float z=distanceAt(p);
      float radius=aperture*smoothstep(.36,2.65,abs(z-focus));
      if(radius>.25){
        vec4 sum=c;
        float count=1.;
        vec2 v=vec2(1.,0.);
        for(int i=0;i<18;i++){
          v=mat2(-.73737,.67549,-.67549,-.73737)*v;
          vec2 q=p+v*sqrt((float(i)+.5)/18.)*radius*pixel;
          float w=smoothstep(.28,.85,abs(distanceAt(q)-focus));
          sum+=textureLod(color,q,max(0.,log2(radius*.35)))*w;count+=w;
        }
        c=sum/count;
      }
      vec3 rgb=c.rgb/max(.001,c.a);
      rgb=pow(max(vec3(0.),rgb),vec3(1.07,1.09,1.11));
      rgb*=1.08-.36*dot(p-.5,p-.5);
      float farBg=smoothstep(.5,2.45,z-focus);
      rgb*=mix(vec3(1.),vec3(.96,.79,.66)*(1.-.54*farBg),sleep);
      gl_FragColor=vec4(rgb,c.a);
      // 夜间掌心近景使窗外照明变暗，保持真实场景的几何和遮挡。
      gl_FragColor.a+=sleep*.68*(1.-c.a);
      
      #include <colorspace_fragment>
      gl_FragColor.rgb*=gl_FragColor.a;
    }`,
    }),
  )
  const camera2 = new T.Camera()
  quad.frustumCulled = false
  const size = new T.Vector2()
  return (camera, strength, sleep) => {
    uniforms.sleep.value = sleep
    renderer.getDrawingBufferSize(size)
    if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y)
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    uniforms.planes.value.set(camera.near, camera.far)
    uniforms.focus.value =
      -pet.head.getWorldPosition(new T.Vector3()).applyMatrix4(camera.matrixWorldInverse).z + 0.17
    uniforms.aperture.value = strength * Math.min(1.6, size.y / 760)
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(quad, camera2)
  }
}
