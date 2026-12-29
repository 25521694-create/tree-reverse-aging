const one=s=>document.querySelector(s)
const vi=document.documentElement.lang==='vi'
const lang=one('[data-lang]')
function locate(){
  lang.hash=location.hash
  const target=document.getElementById(location.hash.slice(1))
  if(target?.tagName==='DETAILS'){
    target.open=true
    target.scrollIntoView({block:'center'})
  }
}
locate()
window.addEventListener('hashchange',locate)
document.querySelectorAll('.float').forEach(a=>a.addEventListener('click',()=>{if(location.hash===a.hash)locate()}))

const copy=one('#copy')
if(copy){
  copy.hidden=false
  copy.onclick=async()=>{
    const a=one('.email a'), status=one('[role=status]')
    try{
      await navigator.clipboard.writeText(a.textContent.trim())
      status.textContent=vi?'Đã sao chép email':'Email copied'
    }catch{
      const range=document.createRange()
      range.selectNodeContents(a)
      const selection=window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      status.textContent=vi?'Đã chọn địa chỉ. Hãy dùng lệnh Sao chép.':'Address selected. Use Copy.'
    }
  }
}
// Coordinates follow the original 2:1 artwork, even when the phone crops it.
const shore=.746
function landscape(img){
  const surface=document.createElement('canvas')
  surface.setAttribute('aria-hidden','true')
  surface.style.zIndex='0'
  let width,height,left,top,render
  const fit=()=>{
    const w=img.clientWidth,h=img.clientHeight
    if(!w||!h)return
    const style=getComputedStyle(img)
    const fill=style.objectFit==='fill'
    width=fill?w:Math.max(w,2*h)
    height=fill?h:width/2
    left=(w-width)*parseFloat(style.objectPosition)/100
    top=(h-height)/2
    const scale=Math.min(devicePixelRatio,2,Math.sqrt(2100000/(w*h)))
    surface.width=Math.round(w*scale)
    surface.height=Math.round(h*scale)
  }
  const point=(clientX,clientY)=>{
    const rect=img.getBoundingClientRect()
    return [(clientX-rect.left-left)/width,(clientY-rect.top-top)/height]
  }
  function init(){
    if(!img.naturalWidth||!img.clientWidth)return
    fit()
    try{
      const gl=surface.getContext('webgl',{alpha:false,antialias:false,depth:false})
      if(gl)render=windAndWater(gl,img)
      else {render=gentleBreeze(surface.getContext('2d'),img);render.fallback=true}
    }catch(err){console.warn('Landscape unavailable',err);return}
    img.after(surface)
    render(0,[],[-left/width,-top/height,img.clientWidth/width,img.clientHeight/height])
  }
  surface.addEventListener('webglcontextlost',e=>{e.preventDefault();surface.style.visibility='hidden';render=null})
  surface.addEventListener('webglcontextrestored',()=>{init();surface.style.visibility='visible'})
  if(img.complete)init()
  else img.addEventListener('load',init,{once:true})
  return {fit,point,get fallback(){return render?.fallback},draw(t,waves){
    if(!render||!width)return
    render(t,waves,[-left/width,-top/height,img.clientWidth/width,img.clientHeight/height])
  }}
}

function windAndWater(gl,img){
  const program=gl.createProgram()
  function attach(type,src){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER,`
    attribute vec2 xy;
    varying vec2 uv;
    void main(){
      gl_Position=vec4(xy,0.,1.);
      uv=vec2(.5,.5)+xy*vec2(.5,-.5);
    }`)
  attach(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 uv;
    uniform sampler2D art;
    uniform vec4 crop;
    uniform float t;
    uniform vec3 waves[4];
    void main(){
      vec2 p=crop.xy+uv*crop.zw;
      vec2 q=p;
      float light=0.;
      if(p.y>${shore}){
        // Small, tightly spaced waves at the shore, longer waves in front.
        float d=(p.y-${shore})*4.;
        float depth=smoothstep(0.,.14,d)*(.28+.72*d);
        float z=log(1.+d*3.);
        float a=sin(z*26.+p.x*13.-t*1.35);
        float b=sin(z*51.-p.x*27.+t*1.83+.7*a);
        float c=sin(z*98.+p.x*47.-t*2.18+b);
        q+=depth*vec2(.003*a+.0018*b,.0036*a+.0019*b+.00072*c);
        light=depth*(.05*(b+c)+.18*pow(max(0.,.5+.25*(b+c)),8.));
        for(int i=0;i<4;i++){
          float age=waves[i].z;
          if(age>=0.){
            vec2 delta=(p-waves[i].xy)*vec2(2.,3.6);
            float r=length(delta);
            float front=r-.165*age;
            float env=smoothstep(-.14,0.,front)*(1.-smoothstep(0.,.027,front))
                     *(1.-smoothstep(.15,2.5,age))*smoothstep(0.,.055,d);
            float pulse=sin(146.*front)*env;
            q+=delta/(.01+r)*vec2(.004,.012)*pulse;
            light+=.38*pulse+.18*env;
          }
        }
      }else if(p.y<.59 && p.x>.45){
        // Wind bends the crown more than the trunk. Branch tips move out of phase.
        float edge=abs(p.x-.727);
        float mask=smoothstep(.45,.51,p.x)*(1.-smoothstep(.94,1.,p.x))
                   *smoothstep(0.,.045,p.y)*(1.-smoothstep(.32,.59,p.y+edge*.73));
        float sway=sin(t*.83)+.38*sin(1.36*t+.52)+.14*sin(2.17*t);
        float flutter=sin(32.*p.x+13.*p.y-1.75*t)+.45*sin(52.*p.x-33.*p.y-2.4*t);
        float bend=mask*(1.-smoothstep(.04,.59,p.y));
        q.x+=bend*(.0036*sway+.00085*flutter);
        q.y+=bend*((p.x-.727)*.017*sway+.00145*flutter);
        light=.044*bend*flutter;
      }
      vec3 col=texture2D(art,q).rgb;
      gl_FragColor=vec4(col*(1.+light)+vec3(.14,.65,.9)*max(0.,light-.085),1.);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const xy=gl.getAttribLocation(program,'xy')
  gl.enableVertexAttribArray(xy)
  gl.vertexAttribPointer(xy,2,gl.FLOAT,false,0,0)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
  const uniform=name=>gl.getUniformLocation(program,name)
  const clock=uniform('t'),crop=uniform('crop'),rings=uniform('waves[0]')
  const data=new Float32Array(12)
  return (t,waves,box)=>{
    data.fill(-1)
    waves.forEach(({u,v,start},i)=>data.set([u,v,t-start],i*3))
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.uniform1f(clock,t)
    gl.uniform4fv(crop,box)
    gl.uniform3fv(rings,data)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

// Lightweight fallback for devices with WebGL disabled.
function gentleBreeze(ctx,img){
  return (t,waves,[x,y,w,h])=>{
    const W=ctx.canvas.width/w,H=ctx.canvas.height/h
    ctx.drawImage(img,-x*W,-y*H,W,H)
    for(let j=0;j<ctx.canvas.height;j+=3){
      const v=y+j/H
      if(v>.48&&v<shore)continue
      const lake=v>=shore
      const shift=lake?(v-shore)*.014*Math.sin(v*217-t*1.6):.003*Math.sin(.83*t)*Math.max(0,1-v/.48)
      const start=lake?0:Math.max(0,.46-x)
      ctx.drawImage(img,(x+start+shift)*img.naturalWidth,v*img.naturalHeight,w*img.naturalWidth,3/H*img.naturalHeight,start*W,j,w*W,3)
    }
  }
}

const motion=one('#motion')
if(motion){
  const hero=one('.hero'), canvas=one('.hero > canvas'), pen=canvas.getContext('2d')
  const scene=landscape(one('.land img'))
  let w,h,frame,last=0,time=0,x=0,y=0,tx=0,ty=0,visible=true
  let waves=[],sparks=[]
  const specks=Array.from({length:124},()=>({x:Math.random(),y:Math.random(),r:.45+Math.random()**4*1.9,f:Math.random()*6}))
  const glow=document.createElement('canvas')
  glow.width=glow.height=48
  const g=glow.getContext('2d')
  g.fillStyle='#c4faff'
  g.shadowColor='#40d6ff'
  g.shadowBlur=10
  g.beginPath()
  g.arc(24,24,6,0,Math.PI*2)
  g.fill()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let paused=reduced.matches
  try{paused=JSON.parse(localStorage.getItem('motionPaused'))??paused}catch{}
  const fit=()=>{
    w=canvas.clientWidth
    h=canvas.clientHeight
    const d=Math.min(1.5,devicePixelRatio)
    canvas.width=w*d
    canvas.height=h*d
    pen.setTransform(d,0,0,d,0,0)
    waves=[]
    sparks=[]
    scene.fit()
    scene.draw(time,waves)
  }
  new ResizeObserver(fit).observe(canvas)
  fit()
  hero.addEventListener('pointermove',e=>{
    if(paused||e.pointerType==='touch')return
    const box=hero.getBoundingClientRect()
    tx=((e.clientX-box.left)/w-.5)*24
    ty=((e.clientY-box.top)/h-.5)*22
  })
  hero.addEventListener('pointerleave',()=>{tx=ty=0})
  hero.addEventListener('click',e=>{
    if(paused||e.target.closest('a,button,input,summary')||window.getSelection()?.type==='Range')return
    const box=hero.getBoundingClientRect()
    const cx=e.clientX-box.left,cy=e.clientY-box.top
    const [u,v]=scene.point(e.clientX,e.clientY)
    if(v>=shore){
      waves.push({u,v,cx,cy,start:time})
      waves=waves.slice(-4)
    }
    for(let i=0;i<(v>=shore?5:18);i++){
      const a=Math.random()*Math.PI*2,speed=(v>=shore?22:65)*(.28+Math.random())
      sparks.push({cx,cy,dx:Math.cos(a)*speed,dy:Math.sin(a)*speed,start:time,life:1.2+Math.random()*1.3})
    }
    sparks=sparks.slice(-90)
  })
  function draw(now){
    frame=requestAnimationFrame(draw)
    if(now-last<15)return
    const dt=Math.min(56,now-last)*.001
    time+=dt
    last=now
    const ease=1-Math.exp(-4*dt)
    x+=(tx-x)*ease
    y+=(ty-y)*ease
    if(Math.abs(tx-x)+Math.abs(ty-y)>.01){
      hero.style.setProperty('--px',x+'px')
      hero.style.setProperty('--py',y+'px')
    }
    waves=waves.filter(s=>time-s.start<2.5)
    scene.draw(time,waves)
    pen.clearRect(0,0,w,h)
    for(const s of specks){
      const cx=s.x*w+Math.sin(time*.38+s.f)*13+x*s.r
      const cy=(h+s.y*h-time*(s.r*4+3)%h)%h+y*s.r
      pen.globalAlpha=(.43+.34*Math.sin(s.f+time*s.r))*Math.max(0,Math.min(1,cy/120,(h-cy)/80))
      pen.drawImage(glow,cx-s.r*4,cy-s.r*4,s.r*8,s.r*8)
    }
    sparks=sparks.filter(s=>time-s.start<s.life)
    for(const s of sparks){
      const a=time-s.start,travel=1-Math.exp(-2*a)
      const cx=s.cx+travel*s.dx+6*a,cy=s.cy+travel*s.dy-22*a
      pen.globalAlpha=(1-a/s.life)**1.5
      pen.drawImage(glow,cx-10,cy-10,20,20)
    }
    if(scene.fallback)for(const s of waves){
      const age=time-s.start
      const radius=Math.min(w*.22,135)*age
      pen.globalAlpha=.46*(1-age/2.5)**2
      pen.strokeStyle='#aeefff'
      pen.beginPath()
      pen.ellipse(s.cx,s.cy,radius,Math.min(radius*.26,(s.v-shore)*h),0,0,Math.PI*2)
      pen.stroke()
    }
  }
  const update=()=>{
    cancelAnimationFrame(frame)
    document.body.classList.toggle('paused',paused)
    motion.title=paused?motion.dataset.off:motion.dataset.on
    motion.setAttribute('aria-label',motion.title)
    if(!paused && visible && !document.hidden){
      last=performance.now()
      frame=requestAnimationFrame(draw)
    }
  }
  motion.hidden=false
  motion.onclick=()=>{
    paused=!paused
    try{localStorage.setItem('motionPaused',JSON.stringify(paused))}catch{}
    update()
  }
  reduced.addEventListener('change',e=>{paused=e.matches;update()})
  document.addEventListener('visibilitychange',update)
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()}).observe(hero)
  update()
}
