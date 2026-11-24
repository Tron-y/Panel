import { useEffect, useRef } from 'react'
import * as THREE from 'three'

const palette = {
  paper: '#f8f1df', edge: '#e5d8b9', ground: '#eeeadd', forest: '#244f44',
  teal: '#34786b', mint: '#a8c7ae', lime: '#d4dbb0', coral: '#db7654', violet: '#aaa2bf'
}

/** A decorative paper world; all interaction stays on the authentication form. */
export default function AuthBookScene() {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    // StrictMode replays effects: never reuse a canvas whose context was released.
    const canvas = document.createElement('canvas')
    Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', opacity: '0' })
    host.dataset.state = 'loading'
    host.dataset.motion = 'static'
    host.classList.remove('auth-book-scene--fallback')
    host.appendChild(canvas)

    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    const textures = new Set<THREE.Texture>()
    const cleanups: Array<() => void> = []
    const scene = new THREE.Scene()
    let renderer: THREE.WebGLRenderer | undefined
    let frame = 0
    let disposed = false
    let failed = false
    let elapsed = 0
    let previousTime = 0
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const pointer = new THREE.Vector2()
    const cameraPointer = new THREE.Vector2()
    const canAnimate = () => !reducedMotion.matches && finePointer.matches
    const stop = () => { cancelAnimationFrame(frame); frame = 0; previousTime = 0 }
    const fallback = () => {
      failed = true
      stop()
      host.dataset.state = 'fallback'
      host.dataset.motion = 'static'
      host.classList.add('auth-book-scene--fallback')
      canvas.style.opacity = '0'
    }

    // Own every GPU resource, including objects not currently attached to the scene.
    const geometry = <T extends THREE.BufferGeometry,>(value: T): T => { geometries.add(value); return value }
    const paper = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => {
      const value = new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0, side: THREE.DoubleSide, ...extra })
      materials.add(value)
      return value
    }
    const mesh = (shape: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const value = new THREE.Mesh(geometry(shape), material)
      value.position.set(x, y, z)
      value.castShadow = true
      value.receiveShadow = true
      parent.add(value)
      return value
    }
    const box = (parent: THREE.Object3D, w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) =>
      mesh(new THREE.BoxGeometry(w, h, d), material, parent, x, y, z)
    const cutout = (shape: THREE.Shape, material: THREE.Material, parent: THREE.Object3D, depth = 0.065) =>
      mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.018, bevelThickness: 0.015, curveSegments: 24 }), material, parent)
    const rectangle = (w: number, h: number, r = 0.08) => {
      const shape = new THREE.Shape()
      shape.moveTo(-w / 2 + r, 0)
      shape.lineTo(w / 2 - r, 0)
      shape.quadraticCurveTo(w / 2, 0, w / 2, r)
      shape.lineTo(w / 2, h - r)
      shape.quadraticCurveTo(w / 2, h, w / 2 - r, h)
      shape.lineTo(-w / 2 + r, h)
      shape.quadraticCurveTo(-w / 2, h, -w / 2, h - r)
      shape.lineTo(-w / 2, r)
      shape.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0)
      return shape
    }
    const triangle = (points: number[], material: THREE.Material, parent: THREE.Object3D) => {
      const shape = new THREE.BufferGeometry()
      shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      shape.computeVertexNormals()
      return mesh(shape, material, parent)
    }
    const print = (parent: THREE.Object3D, text: string, width: number, y: number, color = palette.forest) => {
      const surface = document.createElement('canvas')
      surface.width = 768
      surface.height = 128
      const context = surface.getContext('2d')
      if (!context) return
      context.fillStyle = color
      context.font = '600 48px Arial, sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(text, 384, 64)
      const texture = new THREE.CanvasTexture(surface)
      texture.colorSpace = THREE.SRGBColorSpace
      textures.add(texture)
      const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide })
      materials.add(material)
      mesh(new THREE.PlaneGeometry(width, width / 6), material, parent, 0, y, 0.15).castShadow = false
    }

    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.setClearColor(palette.ground, 1)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      scene.fog = new THREE.Fog(palette.ground, 36, 80)

      const camera = new THREE.OrthographicCamera(-16, 16, 10, -10, 0.1, 100)
      camera.position.set(0, 17.5, 25)
      const lookAt = new THREE.Vector3(0, 1.15, 0)
      camera.lookAt(lookAt)
      scene.add(new THREE.HemisphereLight('#fff9e9', '#a0ad9a', 2.6))
      const sunlight = new THREE.DirectionalLight('#fff2d6', 3.1)
      sunlight.position.set(-10, 19, 12)
      sunlight.castShadow = true
      sunlight.shadow.mapSize.set(1536, 1536)
      Object.assign(sunlight.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 65 })
      sunlight.shadow.bias = -0.0004
      sunlight.shadow.normalBias = 0.035
      sunlight.shadow.radius = 3
      scene.add(sunlight)

      const ivory = paper(palette.paper)
      const edge = paper(palette.edge)
      const forest = paper(palette.forest)
      const teal = paper(palette.teal)
      const mint = paper(palette.mint)
      const lime = paper(palette.lime)
      const coral = paper(palette.coral)
      const violet = paper(palette.violet)
      const ground = mesh(new THREE.PlaneGeometry(200, 200), paper(palette.ground), scene, 0, -0.78, 0)
      ground.rotation.x = -Math.PI / 2
      ground.castShadow = false
      const world = new THREE.Group()
      scene.add(world)

      const sheet = (width: number, depth: number, side: number, offset = 0, front = 8) => {
        const positions: number[] = []
        const indices: number[] = []
        const columns = 28
        const rows = 20
        for (let row = 0; row <= rows; row++) {
          for (let column = 0; column <= columns; column++) {
            const u = column / columns
            const v = row / rows
            positions.push(side * (0.04 + u * width), offset + 0.28 * u * u + 0.075 * Math.sin(v * Math.PI), front - depth + v * depth)
            if (column < columns && row < rows) {
              const a = row * (columns + 1) + column
              const b = a + 1
              const c = a + columns + 1
              const d = c + 1
              indices.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
            }
          }
        }
        const shape = new THREE.BufferGeometry()
        shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        shape.setIndex(indices)
        shape.computeVertexNormals()
        return shape
      }

      // Separate leaves reveal a real paper block, a cloth cover, and the spine.
      for (const side of [-1, 1]) {
        const cover = cutout(rectangle(13.75, 13.2, 0.2), forest, world, 0.14)
        cover.rotation.x = -Math.PI / 2
        cover.position.set(side * 6.93, -0.54, 8.25)
        for (let layer = 0; layer < 6; layer++) {
          mesh(sheet(13.5 - layer * 0.025, 12.8 - layer * 0.018, side, -0.36 + layer * 0.07), layer === 5 ? ivory : edge, world)
        }
      }
      box(world, 0.18, 0.18, 12.7, edge, 0, -0.22, 1.6)
      box(world, 0.035, 0.012, 12.5, forest, 0, 0.004, 1.6)
      const turningPage = new THREE.Group()
      turningPage.position.y = 0.075
      world.add(turningPage)
      mesh(sheet(13.3, 3.2, 1, 0, 8), ivory, turningPage)

      const left = new THREE.Group()
      const right = new THREE.Group()
      left.position.set(-7.8, 0.18, 0)
      right.position.set(7.7, 0.18, -0.2)
      world.add(left, right)

      const hill = (parent: THREE.Object3D, w: number, h: number, material: THREE.Material, x: number, z: number, lean: number) => {
        const outline = new THREE.Shape()
        outline.moveTo(-w / 2, 0)
        outline.lineTo(-w / 2, h * 0.18)
        outline.bezierCurveTo(-w * 0.45, h * 0.85, -w * 0.17, h * 1.12, w * 0.04, h * 0.87)
        outline.bezierCurveTo(w * 0.18, h * 0.72, w * 0.28, h * 1.02, w / 2, h * 0.35)
        outline.lineTo(w / 2, 0)
        outline.closePath()
        const value = cutout(outline, material, parent)
        value.position.set(x, 0, z)
        value.rotation.y = lean
        value.rotation.x = -0.12
        return value
      }
      hill(left, 10, 4.8, mint, -1.3, -3.1, 0.21)
      hill(left, 6.1, 3.5, forest, -2, -1.4, -0.18)
      hill(left, 5.6, 2.2, teal, 1, 1.5, 0.19)
      hill(right, 10.2, 5.8, lime, 1.6, -4, -0.25)
      hill(right, 7, 4, mint, 2, -2.5, 0.18)
      hill(right, 6.5, 2.4, teal, 0, 1.4, -0.22)
      // Broad far silhouettes continue beyond the book into the edges of the view.
      hill(world, 18, 4.3, paper('#dddcc8'), -17, -11, 0.05)
      hill(world, 17, 5.1, paper('#d0d7c0'), 17, -13, -0.1)
      const sun = mesh(new THREE.CircleGeometry(2.55, 64), paper('#e9b79b'), world, 9.9, 6.1, -13)
      sun.castShadow = false
      const sunFold = mesh(new THREE.CircleGeometry(2.55, 64, Math.PI / 2, Math.PI), paper('#efd0b7'), sun, 0, 0, 0.02)
      sunFold.rotation.y = -0.12

      const arch = new THREE.Shape()
      arch.moveTo(-2.15, 0)
      arch.lineTo(-2.15, 3.55)
      arch.absarc(0, 3.55, 2.15, Math.PI, 0, true)
      arch.lineTo(2.15, 0)
      arch.closePath()
      const opening = new THREE.Path()
      opening.moveTo(-1.48, -0.05)
      opening.lineTo(1.48, -0.05)
      opening.lineTo(1.48, 3.55)
      opening.absarc(0, 3.55, 1.48, 0, Math.PI, false)
      opening.closePath()
      arch.holes.push(opening)
      const gateway = cutout(arch, forest, right, 0.28)
      gateway.position.set(0.8, 0.08, -1.7)
      gateway.rotation.y = -0.24
      for (let step = 0; step < 5; step++) {
        box(right, 3.9 - step * 0.24, 0.18, 0.55, step % 2 ? ivory : violet, 0.8, step * 0.18, 1 - step * 0.48)
      }

      const resume = new THREE.Group()
      resume.position.set(0.1, 0.12, 0.3)
      resume.rotation.set(-0.08, 0.2, 0.1)
      left.add(resume)
      const resumeBacking = cutout(rectangle(3.75, 5.1), coral, resume, 0.1)
      resumeBacking.position.set(0.19, 0.1, -0.15)
      resumeBacking.rotation.z = -0.075
      cutout(rectangle(3.7, 5.1), ivory, resume, 0.1)
      print(resume, '01 / YOUR STORY', 2.9, 4.57)
      mesh(new THREE.CircleGeometry(0.35, 32), mint, resume, -0.97, 3.63, 0.15)
      mesh(new THREE.CircleGeometry(0.13, 24), forest, resume, -0.97, 3.77, 0.17)
      const shoulders = mesh(new THREE.CircleGeometry(0.24, 24, 0, Math.PI), forest, resume, -0.97, 3.45, 0.17)
      shoulders.rotation.z = 0
      for (let line = 0; line < 6; line++) {
        box(resume, line < 2 ? 1.35 : 2.65 - (line % 3) * 0.32, line === 0 ? 0.13 : 0.055, 0.025, line < 2 ? forest : mint, line < 2 ? 0.45 : 0, 3.85 - line * 0.46, 0.15)
      }
      box(resume, 2.65, 0.02, 0.02, edge, 0, 1.19, 0.15)
      print(resume, 'MAKE IT YOURS', 2.5, 0.66)
      triangle([-1.8, 0, 0, 1.8, 0, 0, 0, 1.5, -1.1], mint, resume)

      const conversation = new THREE.Group()
      conversation.position.set(-0.75, 0.08, 0.2)
      conversation.rotation.set(-0.06, -0.2, -0.095)
      right.add(conversation)
      cutout(rectangle(3.45, 4.3), coral, conversation, 0.12)
      print(conversation, '02 / THE CONVERSATION', 3.15, 3.78, palette.paper)
      const speech = rectangle(2.55, 1.35, 0.2)
      const bubble = cutout(speech, ivory, conversation, 0.06)
      bubble.position.set(0, 1.75, 0.15)
      triangle([-0.8, 1.78, 0.19, -0.8, 1.36, 0.19, -0.27, 1.78, 0.19], ivory, conversation)
      for (let dot = 0; dot < 3; dot++) mesh(new THREE.CircleGeometry(0.115, 20), forest, conversation, (dot - 1) * 0.48, 2.41, 0.25)
      print(conversation, "LET'S TALK.", 2.65, 0.91, palette.paper)
      const bookmark = box(conversation, 0.55, 0.9, 0.035, forest, 0.88, 0.2, 0.17)
      bookmark.rotation.z = -0.08

      const tree = (parent: THREE.Object3D, x: number, z: number, height: number, material: THREE.Material, yaw: number) => {
        const group = new THREE.Group()
        group.position.set(x, 0.24, z)
        group.rotation.y = yaw
        parent.add(group)
        box(group, 0.09, height * 0.72, 0.09, forest, 0, height * 0.36, 0)
        const leaf = new THREE.Shape()
        leaf.moveTo(0, height * 0.35)
        leaf.bezierCurveTo(-height * 0.52, height * 0.64, -height * 0.36, height * 0.94, 0, height)
        leaf.bezierCurveTo(height * 0.4, height * 0.87, height * 0.45, height * 0.58, 0, height * 0.35)
        cutout(leaf, material, group)
        triangle([0, height * 0.35, 0.085, 0, height, 0.085, height * 0.25, height * 0.66, 0.1], material === forest ? teal : lime, group)
        triangle([-0.5, 0, 0.2, 0.5, 0, 0.2, 0, 0.9, -0.15], material, group)
      }
      tree(left, -3.7, 3, 4.7, forest, 0.26)
      tree(left, 2.6, 2.65, 2.65, coral, -0.32)
      tree(left, -4.8, -2.2, 3, lime, 0.3)
      tree(right, 3.7, 3.1, 4.15, forest, -0.27)
      tree(right, -2.35, 3, 2.35, mint, 0.23)
      tree(right, 4.4, -2, 3.3, coral, -0.3)

      // A curved paper ribbon winds through the foreground and into the story.
      const trail = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-13, 0.36, 4.8), new THREE.Vector3(-8, 0.28, 5.5),
        new THREE.Vector3(-3.7, 0.21, 4), new THREE.Vector3(2.8, 0.23, 4.1), new THREE.Vector3(9.3, 0.39, 2.4)
      ])
      const ribbon: number[] = []
      const ribbonIndices: number[] = []
      for (let index = 0; index <= 90; index++) {
        const at = trail.getPoint(index / 90)
        const tangent = trail.getTangent(index / 90)
        const across = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(0.26)
        ribbon.push(at.x + across.x, at.y, at.z + across.z, at.x - across.x, at.y, at.z - across.z)
        if (index < 90) { const a = index * 2; ribbonIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
      }
      const ribbonShape = new THREE.BufferGeometry()
      ribbonShape.setAttribute('position', new THREE.Float32BufferAttribute(ribbon, 3))
      ribbonShape.setIndex(ribbonIndices)
      ribbonShape.computeVertexNormals()
      mesh(ribbonShape, coral, world)
      for (let index = 0; index < 8; index++) {
        const tile = box(world, 0.48, 0.04, 0.72, ivory, -10.5 + index * 0.7, 0.39, 5.1 + Math.sin(index * 0.4) * 0.4)
        tile.rotation.y = -0.24 + index * 0.04
      }
      const flight = new THREE.Group()
      flight.position.set(-5.4, 6.5, -3.5)
      flight.rotation.set(0.18, -0.25, -0.3)
      world.add(flight)
      triangle([-0.9, 0, 0, 0.9, 0.18, 0, -0.12, 0.37, 0.46], ivory, flight)
      triangle([-0.9, 0, 0, 0.9, 0.18, 0, -0.25, -0.1, -0.45], coral, flight)

      const render = () => {
        if (disposed || failed) return
        try { renderer?.render(scene, camera) } catch { fallback() }
      }
      const resize = () => {
        if (disposed || failed || !renderer) return
        const { width, height } = host.getBoundingClientRect()
        if (!width || !height) return
        const aspect = width / height
        const viewHeight = aspect < 0.8 ? 22 : 19
        const verticalOffset = aspect < 0.8 ? 2.5 : 2.1
        camera.left = -viewHeight * aspect / 2
        camera.right = viewHeight * aspect / 2
        camera.top = viewHeight / 2 + verticalOffset
        camera.bottom = -viewHeight / 2 + verticalOffset
        camera.updateProjectionMatrix()
        const sidePosition = Math.min(7.8, Math.max(4.2, viewHeight * aspect * 0.29))
        const sideScale = THREE.MathUtils.clamp(aspect / 1.1, 0.63, 1)
        left.position.x = -sidePosition
        right.position.x = sidePosition
        left.scale.setScalar(sideScale)
        right.scale.setScalar(sideScale)
        world.position.y = -0.15
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
        renderer.setSize(width, height, false)
        render()
      }
      const animate = (time: number) => {
        frame = 0
        if (disposed || failed || document.hidden || !canAnimate()) return
        if (previousTime) elapsed += Math.min((time - previousTime) / 1000, 0.05)
        previousTime = time
        cameraPointer.lerp(pointer, 0.035)
        camera.position.set(cameraPointer.x * 0.68, 17.5 + cameraPointer.y * 0.4, 25)
        camera.lookAt(lookAt)
        world.rotation.y = cameraPointer.x * 0.018
        const phase = elapsed % 24
        turningPage.rotation.z = phase > 12 ? Math.pow(Math.sin((phase - 12) / 12 * Math.PI), 2) * 2.78 : 0
        flight.position.y = 6.5 + Math.sin(elapsed * 0.55) * 0.13
        flight.rotation.z = -0.3 + Math.sin(elapsed * 0.35) * 0.035
        render()
        if (!failed) frame = requestAnimationFrame(animate)
      }
      const syncMotion = () => {
        stop()
        pointer.set(0, 0)
        host.dataset.motion = reducedMotion.matches ? 'reduced' : canAnimate() && !document.hidden ? 'active' : 'static'
        if (canAnimate() && !document.hidden && !failed) frame = requestAnimationFrame(animate)
        else {
          cameraPointer.set(0, 0)
          camera.position.set(0, 17.5, 25)
          camera.lookAt(lookAt)
          world.rotation.y = 0
          turningPage.rotation.z = 0
          if (!document.hidden) render()
        }
      }
      const move = (event: PointerEvent) => {
        if (!canAnimate() || event.pointerType === 'touch') return
        pointer.set(event.clientX / window.innerWidth * 2 - 1, 1 - event.clientY / window.innerHeight * 2)
      }
      const leave = () => pointer.set(0, 0)
      const contextLost = (event: Event) => { event.preventDefault(); fallback() }
      const observer = new ResizeObserver(resize)
      observer.observe(host)
      window.addEventListener('pointermove', move, { passive: true })
      document.documentElement.addEventListener('pointerleave', leave)
      document.addEventListener('visibilitychange', syncMotion)
      reducedMotion.addEventListener('change', syncMotion)
      finePointer.addEventListener('change', syncMotion)
      canvas.addEventListener('webglcontextlost', contextLost)
      cleanups.push(() => {
        observer.disconnect()
        window.removeEventListener('pointermove', move)
        document.documentElement.removeEventListener('pointerleave', leave)
        document.removeEventListener('visibilitychange', syncMotion)
        reducedMotion.removeEventListener('change', syncMotion)
        finePointer.removeEventListener('change', syncMotion)
        canvas.removeEventListener('webglcontextlost', contextLost)
      })
      resize()
      if (!failed) {
        host.dataset.state = 'ready'
        host.classList.remove('auth-book-scene--fallback')
        canvas.style.opacity = '1'
        syncMotion()
      }
    } catch {
      fallback()
    }

    return () => {
      disposed = true
      stop()
      cleanups.forEach(cleanup => cleanup())
      geometries.forEach(value => value.dispose())
      materials.forEach(value => value.dispose())
      textures.forEach(value => value.dispose())
      scene.clear()
      renderer?.dispose()
      renderer?.forceContextLoss()
      canvas.remove()
    }
  }, [])

  return (
    <div ref={hostRef} className="auth-book-scene" data-state="loading" data-motion="static" aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} />
  )
}
