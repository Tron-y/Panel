import { useEffect, useRef } from 'react'

export default function AuthFoldScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const drawingContext: CanvasRenderingContext2D = ctx
    const root = canvas.parentElement?.parentElement
    if (!root) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    let width = 0, height = 0, frame = 0, clock = 0, previous = 0, lastDraw = 0
    const position = { x: 0, y: 0 }
    const target = { x: 0, y: 0 }
    const motion = { strength: 0.8 }
      function polygon(points: number[][], colors: string[], gradientDirection?: number[][], shadow = false) {
        const pointsPx = points.map(p => [p[0] * width, p[1] * height]);
        drawingContext.beginPath();
        pointsPx.forEach((point, index) => index ? drawingContext.lineTo(point[0], point[1]) : drawingContext.moveTo(point[0], point[1]));
        drawingContext.closePath();
        const start = gradientDirection ? gradientDirection[0] : points[0];
        const end = gradientDirection ? gradientDirection[1] : points[points.length - 1];
        const gradient = drawingContext.createLinearGradient(start[0]*width, start[1]*height, end[0]*width, end[1]*height);
        colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
        drawingContext.fillStyle = gradient;
        drawingContext.shadowColor = shadow ? 'rgba(27,29,22,.17)' : 'transparent';
        drawingContext.shadowBlur = shadow ? 24 : 0;
        drawingContext.shadowOffsetX = shadow ? 13 : 0;
        drawingContext.shadowOffsetY = shadow ? 13 : 0;
        drawingContext.fill();
        drawingContext.shadowColor = 'transparent';
        drawingContext.shadowBlur = 0;
        drawingContext.shadowOffsetX = 0;
        drawingContext.shadowOffsetY = 0;
      }
      function draw() {
        if (!ctx || !width || !height) return;
        const moving = reduced.matches ? 0 : motion.strength;
        const breath = Math.sin(clock * .00024) * moving;
        const px = position.x * moving, py = position.y * moving;
        drawingContext.clearRect(0, 0, width, height);
        const glow = drawingContext.createRadialGradient(width*(.49+px*.025), height*.38, 0, width*.5, height*.44, width*.8);
        glow.addColorStop(0, '#fffffc'); glow.addColorStop(.42, '#f8f8f3'); glow.addColorStop(1, '#e7e8e1');
        drawingContext.fillStyle = glow;
        drawingContext.fillRect(0,0,width,height);
        if (width <= 680) {
          drawingContext.save();
          drawingContext.translate(px*4, py*3 + breath*2);
          polygon([[-.25,.02],[.12,.13],[.00,.66],[-.26,.78]], ['#fdfdf8','#d9dbd2'], [[.03,.25],[-.14,.28]], true);
          polygon([[-.25,.02],[-.13,.055],[-.28,.74],[-.40,.70]], ['#a4a79c','#45493f']);
          polygon([[.00,.66],[.065,.135],[.12,.13]], ['#e3e5dc','#fcfcf7']);
          polygon([[.96,-.15],[1.22,-.15],[1.11,.52],[.94,.46]], ['#2d3028','#5c6054','#23271e'], [[.95,.2],[1.1,.24]], true);
          polygon([[1.02,-.15],[1.07,-.15],[.99,.48],[.94,.46]], ['#74796a','#252a20'], [[.98,.3],[1.035,.31]]);
          polygon([[-.28,.88],[.39,.985],[.26,1.16],[-.35,1.08]], ['#45493f','#171c13'], [[-.2,1],[.3,.98]], true);
          polygon([[-.28,.88],[.39,.985],[.34,1.045],[-.32,.95]], ['#f9faf3','#c8cdbd'], [[.12,.94],[.10,1.04]]);
          polygon([[.76,.85],[1.25,.67],[1.35,1.24],[.45,1.12]], ['#fefff8','#b8bfa9'], [[.77,.90],[.97,1.14]], true);
          polygon([[.83,.825],[.91,.797],[.68,1.16],[.57,1.10]], ['#d9ddcf','#fffef8'], [[.74,.97],[.80,1]]);
          polygon([[1.04,.75],[1.15,.71],[.99,1.14],[.87,1.15]], ['#f4f5ec','#a6ae97'], [[.95,.98],[1.02,1.02]]);
          drawingContext.restore();
        } else {
          drawingContext.save();
          drawingContext.translate(px*7 + breath*2, py*5 + breath*1.4);
          const top = [[-.22,-.12],[-.13,-.075],[-.04,-.03],[.05,.02],[.14,.07],[.23,.12],[.32,.17]];
          const bottom = [[-.36,1.19],[-.28,1.16],[-.20,1.13],[-.12,1.10],[-.04,1.07],[.04,1.04],[.12,1.01]];
          const tones = [['#a6a99e','#44483c'],['#f8f9f0','#cdd1c1'],['#a7ac9b','#646c57'],['#fffff8','#d4d8c9'],['#b2b8a5','#777f68'],['#fffffa','#dce0d1']];
          polygon([top[0],top[6],bottom[6],bottom[0]], ['#e6e9dd','#c5cab7'], [[.1,.3],[-.03,.4]], true);
          for (let i=0; i<6; i++) {
            polygon([top[i],top[i+1],bottom[i+1],bottom[i]], tones[i], [[top[i][0],.38],[top[i+1][0],.39]]);
          }
          polygon([[-.12,.62],[.12,1.01],[-.06,1.18],[-.33,.91]], ['#fafbf3','#c4cab6'], [[-.07,.78],[.01,.99]], true);
          polygon([[-.12,.62],[-.08,.85],[.12,1.01]], ['#eef1e4','#a8b198'], [[-.10,.73],[.03,.91]]);
          drawingContext.restore();
          drawingContext.save();
          drawingContext.translate(-px*8 - breath*2, -py*3 - breath*1.8);
          const rt = [[.93,-.16],[.992,-.08],[1.054,0],[1.116,.08],[1.178,.16],[1.24,.24]];
          const rb = [[.715,1.16],[.795,1.11],[.875,1.06],[.955,1.01],[1.035,.96],[1.115,.91]];
          const darks = [['#4b5042','#191e14'],['#171c13','#575e4c'],['#68705c','#252c1e'],['#10170d','#4e5842'],['#727c62','#293320']];
          polygon([rt[0],rt[5],rb[5],rb[0]], ['#353c2b','#1f2618'], [[.85,.3],[1,.5]], true);
          for (let i=0; i<5; i++) polygon([rt[i],rt[i+1],rb[i+1],rb[i]], darks[i], [[rt[i][0]-.04,.39],[rt[i+1][0]-.04,.40]]);
          polygon([[.958,.30],[1.022,.32],[.86,1.20],[.732,1.16]], ['#fffff7','#c6cdb9'], [[.81,.66],[.94,.70]], true);
          polygon([[.958,.30],[.925,.64],[.732,1.16]], ['#c1c8b2','#fffef6'], [[.80,.93],[.90,.98]]);
          polygon([[1.022,.32],[1.09,.34],[.987,1.20],[.86,1.20]], ['#d1d7c2','#f4f6e9'], [[.91,.87],[1.03,.88]]);
          drawingContext.restore();
        }
        drawingContext.save();
        drawingContext.globalCompositeOperation = 'saturation';
        drawingContext.fillStyle = '#808080';
        drawingContext.fillRect(0,0,width,height);
        drawingContext.restore();
      }
    const resize = () => {
      width = root.clientWidth
      height = root.clientHeight
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      drawingContext.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
      synchronize()
    }
    const active = () => !document.hidden && !reduced.matches
    const tick = (now: number) => {
      frame = 0
      if (!active()) return
      clock += previous ? Math.min(now - previous, 50) : 0
      previous = now
      if (now - lastDraw > 32) {
        position.x += (target.x - position.x) * 0.13
        position.y += (target.y - position.y) * 0.13
        draw()
        lastDraw = now
      }
      frame = window.requestAnimationFrame(tick)
    }
    function synchronize() {
      if (active()) {
        if (!frame) { previous = 0; frame = window.requestAnimationFrame(tick) }
      } else {
        window.cancelAnimationFrame(frame)
        frame = 0
        previous = 0
        draw()
      }
    }
    const onPointerMove = (event: PointerEvent) => {
      if (reduced.matches || !finePointer.matches) return
      const bounds = root.getBoundingClientRect()
      target.x = (event.clientX - bounds.left) / bounds.width - 0.5
      target.y = (event.clientY - bounds.top) / bounds.height - 0.5
    }
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    root.addEventListener('pointermove', onPointerMove)
    document.addEventListener('visibilitychange', synchronize)
    reduced.addEventListener('change', synchronize)
    resize()
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      root.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', synchronize)
      reduced.removeEventListener('change', synchronize)
    }
  }, [])

  return <canvas ref={canvasRef} className="fold-sculpture" aria-hidden="true" />
}
