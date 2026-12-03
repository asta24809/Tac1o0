const tacos=(window.TACO_DATA||[]).slice().sort((a,b)=>a.mood-b.mood||a.order-b.order||a.number-b.number)
const grid=document.querySelector('#tacoGrid')
const range=document.querySelector('#moodRange')
let displayedMood=null

const SVG_NS='http://www.w3.org/2000/svg'
const makeSvg=(tag,attrs={})=>{
  const node=document.createElementNS(SVG_NS,tag)
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value))
  return node
}
const corners={
  tl:(w,h)=>({x:0,y:0}),tr:(w,h)=>({x:w,y:0}),
  bl:(w,h)=>({x:0,y:h}),br:(w,h)=>({x:w,y:h})
}

function moodFromSlider(){return Math.max(1,Math.min(5,Math.round(+range.value/25)+1))}

function initStickerPeels(root){
  root.querySelectorAll('.sticker-frame:not([data-peel-ready])').forEach(frame=>{
    frame.dataset.peelReady='true'
    const card=frame.closest('.taco-card'),img=frame.querySelector('.sticker-image'),svg=frame.querySelector('.peel-svg')
    const id=`peel-${card.dataset.stickerId}`
    const defs=makeSvg('defs')
    const remainClip=makeSvg('clipPath',{id:`${id}-remain`,'clipPathUnits':'userSpaceOnUse'})
    const flapClip=makeSvg('clipPath',{id:`${id}-flap`,'clipPathUnits':'userSpaceOnUse'})
    const remainPath=makeSvg('path'),flapPath=makeSvg('path')
    remainClip.append(remainPath);flapClip.append(flapPath)
    const shadow=makeSvg('filter',{id:`${id}-shadow`,x:'-55%',y:'-55%',width:'210%',height:'210%'})
    shadow.append(makeSvg('feDropShadow',{dx:'-1',dy:'4',stdDeviation:'3.5','flood-color':'#332219','flood-opacity':'.34'}))
    const backGradient=makeSvg('linearGradient',{id:`${id}-back`,x1:'0',y1:'0',x2:'1',y2:'1'})
    backGradient.append(makeSvg('stop',{offset:'0','stop-color':'#fffefa'}),makeSvg('stop',{offset:'.58','stop-color':'#f5eddf'}),makeSvg('stop',{offset:'1','stop-color':'#c9b8a2'}))
    defs.append(remainClip,flapClip,shadow,backGradient)

    const base=makeSvg('image',{x:'0',y:'0','clip-path':`url(#${id}-remain)`})
    const folded=makeSvg('g',{filter:`url(#${id}-shadow)`})
    const back=makeSvg('rect',{x:'0',y:'0',fill:`url(#${id}-back)`,'clip-path':`url(#${id}-flap)`})
    // This is an opaque lifted face. The previous translucent duplicate caused the ghosting underneath.
    const lifted=makeSvg('image',{x:'0',y:'0','clip-path':`url(#${id}-flap)`})
    const crease=makeSvg('path',{fill:'none',stroke:'rgba(63,43,28,.25)','stroke-width':'1.4','stroke-linecap':'round'})
    const highlight=makeSvg('path',{fill:'none',stroke:'rgba(255,255,255,.72)','stroke-width':'1','stroke-linecap':'round'})
    folded.append(back,lifted);svg.append(defs,base,folded,crease,highlight)

    let size={w:100,h:100},drag=null,raf=0
    const original=img.currentSrc||img.src
    const setHref=node=>{node.setAttribute('href',original);node.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',original)}
    const resetShape=()=>{
      remainPath.setAttribute('d',`M0 0H${size.w}V${size.h}H0Z`);flapPath.setAttribute('d','M0 0Z')
      folded.style.display='none';crease.setAttribute('d','');highlight.setAttribute('d','')
    }
    const setSize=()=>{
      const r=frame.getBoundingClientRect();if(r.width<1||r.height<1)return
      size={w:r.width,h:r.height};svg.setAttribute('viewBox',`0 0 ${size.w} ${size.h}`);svg.setAttribute('preserveAspectRatio','none')
      for(const node of [base,lifted]){node.setAttribute('width',size.w);node.setAttribute('height',size.h);node.setAttribute('preserveAspectRatio','xMidYMid slice');setHref(node)}
      back.setAttribute('width',size.w);back.setAttribute('height',size.h);resetShape()
    }
    const revealPeelLayer=()=>{
      if(!img.complete||!img.naturalWidth)return
      const decoded=typeof img.decode==='function'?img.decode().catch(()=>{}):Promise.resolve()
      decoded.then(()=>requestAnimationFrame(()=>{setSize();frame.classList.add('peel-ready')}))
    }
    img.addEventListener('load',revealPeelLayer,{once:true})
    img.addEventListener('error',()=>frame.classList.remove('peel-ready'),{once:true})
    setSize();revealPeelLayer();if('ResizeObserver'in window)new ResizeObserver(setSize).observe(frame);else window.addEventListener('resize',setSize)

    const toCorner=(p,c)=>({x:c.includes('r')?size.w-p.x:p.x,y:c.includes('b')?size.h-p.y:p.y})
    const mapPoint=(p,c)=>({x:c.includes('r')?size.w-p.x:p.x,y:c.includes('b')?size.h-p.y:p.y})
    const reflectAcross=(a,b)=>{
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.max(1,Math.hypot(dx,dy)),nx=-dy/len,ny=dx/len
      const A=1-2*nx*nx,B=-2*nx*ny,C=-2*nx*ny,D=1-2*ny*ny,E=2*(nx*nx*a.x+nx*ny*a.y),F=2*(nx*ny*a.x+ny*ny*a.y)
      folded.setAttribute('transform',`matrix(${A} ${B} ${C} ${D} ${E} ${F})`)
    }
    // Clip the square against the perpendicular bisector between the anchored corner and dragged point.
    const clipHalfPlane=(poly,px,py,limit,keepLess)=>{
      const out=[]
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],fa=px*a.x+py*a.y-limit,fb=px*b.x+py*b.y-limit
        const ia=keepLess?fa<=1e-5:fa>=-1e-5,ib=keepLess?fb<=1e-5:fb>=-1e-5
        if(ia)out.push(a)
        if(ia!==ib){const t=fa/(fa-fb);out.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})}
      }
      return out
    }
    const polygonPath=(poly,c)=>poly.length>=3?`M${mapPoint(poly[0],c).x} ${mapPoint(poly[0],c).y}${poly.slice(1).map(p=>{const q=mapPoint(p,c);return`L${q.x} ${q.y}`}).join('')}Z`:'M0 0Z'
    const update=local=>{
      if(!drag)return
      const {w,h}=size,p=toCorner(local,drag.corner)
      // Let the pointer pass beyond the opposite corner. That is necessary for the fold to travel past the diagonal.
      const x=Math.max(0,Math.min(w*2.4,p.x)),y=Math.max(0,Math.min(h*2.4,p.y)),r2=x*x+y*y
      if(r2<.8){resetShape();return}
      const limit=r2/2,box=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]
      const flap=clipHalfPlane(box,x,y,limit,true),remain=clipHalfPlane(box,x,y,limit,false)
      remainPath.setAttribute('d',polygonPath(remain,drag.corner));flapPath.setAttribute('d',polygonPath(flap,drag.corner))
      if(flap.length<3){folded.style.display='none';return}
      folded.style.display='block'
      const crossings=[]
      for(let i=0;i<box.length;i++){
        const a=box[i],b=box[(i+1)%box.length],fa=x*a.x+y*a.y-limit,fb=x*b.x+y*b.y-limit
        if(fa*fb<0){const t=fa/(fa-fb);crossings.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})}
      }
      if(crossings.length>=2){
        const A=mapPoint(crossings[0],drag.corner),B=mapPoint(crossings[1],drag.corner);reflectAcross(A,B)
        const dx=B.x-A.x,dy=B.y-A.y,l=Math.max(1,Math.hypot(dx,dy)),m={x:(A.x+B.x)/2,y:(A.y+B.y)/2},bulge=Math.min(8,l*.055)
        const q={x:m.x+dy/l*bulge,y:m.y-dx/l*bulge},seam=`M${A.x} ${A.y}Q${q.x} ${q.y} ${B.x} ${B.y}`
        crease.setAttribute('d',seam);highlight.setAttribute('d',seam)
      }else{crease.setAttribute('d','');highlight.setAttribute('d','')}
    }
    const animateBack=()=>{
      if(!drag||drag.returning)return
      drag.returning=true
      const from={...drag.point},corner=drag.corner,C=corners[corner](size.w,size.h),started=performance.now(),duration=420
      cancelAnimationFrame(raf)
      const step=now=>{
        const t=Math.min(1,(now-started)/duration),ease=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
        drag.point={x:from.x+(C.x-from.x)*ease,y:from.y+(C.y-from.y)*ease};update(drag.point)
        if(t<1)raf=requestAnimationFrame(step);else{drag=null;card.classList.remove('is-peeling');resetShape()}
      }
      raf=requestAnimationFrame(step)
    }
    frame.addEventListener('pointerdown',event=>{
      if(event.button!==undefined&&event.button!==0)return
      event.preventDefault();cancelAnimationFrame(raf);setSize()
      const r=frame.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top
      const corner=`${y<r.height/2?'t':'b'}${x<r.width/2?'l':'r'}`,C=corners[corner](r.width,r.height)
      drag={corner,point:C,down:{x,y},returning:false};card.classList.add('is-peeling');frame.setPointerCapture(event.pointerId)
    })
    frame.addEventListener('pointermove',event=>{if(!drag||drag.returning)return;const r=frame.getBoundingClientRect();drag.point={x:corners[drag.corner](size.w,size.h).x+event.clientX-r.left-drag.down.x,y:corners[drag.corner](size.w,size.h).y+event.clientY-r.top-drag.down.y};update(drag.point)})
    frame.addEventListener('pointerup',animateBack);frame.addEventListener('pointercancel',animateBack);frame.addEventListener('lostpointercapture',animateBack)
    card.addEventListener('keydown',event=>{
      if(event.key!=='Enter'&&event.key!==' ')return
      event.preventDefault();cancelAnimationFrame(raf);const corner='tr',C=corners[corner](size.w,size.h)
      drag={corner,point:C,returning:false};card.classList.add('is-peeling')
      const target={x:size.w*.55,y:size.h*.55},started=performance.now(),duration=280
      const pulse=now=>{const t=Math.min(1,(now-started)/duration),ease=1-Math.pow(1-t,3);drag.point={x:C.x+(target.x-C.x)*ease,y:C.y+(target.y-C.y)*ease};update(drag.point);if(t<1)raf=requestAnimationFrame(pulse);else animateBack()}
      raf=requestAnimationFrame(pulse)
    })
  })
}

function initDraggableCover(){
  const stage=document.querySelector('#coverStage')
  if(!stage)return
  const parts=[...stage.querySelectorAll('.cover-part[data-draggable="true"]')]
  parts.forEach(part=>{
    part._dragX=0;part._dragY=0
    part.setAttribute('aria-grabbed','false')
    part.addEventListener('pointerdown',event=>{
      if(event.button!==undefined&&event.button!==0)return
      event.preventDefault()
      part._dragStart={pointerId:event.pointerId,x:event.clientX,y:event.clientY,dragX:part._dragX,dragY:part._dragY}
      part.classList.add('is-dragging')
      part.setAttribute('aria-grabbed','true')
      document.body.classList.add('cursor-grabbing')
      part.setPointerCapture(event.pointerId)
    })
    part.addEventListener('pointermove',event=>{
      const start=part._dragStart
      if(!start||start.pointerId!==event.pointerId)return
      part._dragX=start.dragX+event.clientX-start.x
      part._dragY=start.dragY+event.clientY-start.y
      part.style.setProperty('--drag-x',`${part._dragX}px`)
      part.style.setProperty('--drag-y',`${part._dragY}px`)
    })
    const finish=event=>{
      const start=part._dragStart
      if(!start||(event.pointerId!==undefined&&start.pointerId!==event.pointerId))return
      part._dragStart=null
      part.classList.remove('is-dragging')
      part.setAttribute('aria-grabbed','false')
      document.body.classList.remove('cursor-grabbing')
    }
    part.addEventListener('pointerup',finish)
    part.addEventListener('pointercancel',finish)
    part.addEventListener('lostpointercapture',finish)
    part.addEventListener('keydown',event=>{
      const step=event.shiftKey?20:6
      if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return
      event.preventDefault()
      if(event.key==='ArrowLeft')part._dragX-=step
      if(event.key==='ArrowRight')part._dragX+=step
      if(event.key==='ArrowUp')part._dragY-=step
      if(event.key==='ArrowDown')part._dragY+=step
      part.style.setProperty('--drag-x',`${part._dragX}px`)
      part.style.setProperty('--drag-y',`${part._dragY}px`)
    })
  })
}

function initMoodSliderCursor(){
  const area=range.closest('.slider-control')
  if(!area)return
  const cursor=document.createElement('img')
  cursor.className='mood-cursor-proxy'
  cursor.src='assets/ui/cursor-point-64.png'
  cursor.alt=''
  cursor.setAttribute('aria-hidden','true')
  document.body.append(cursor)
  let pressed=false
  const move=event=>{
    cursor.style.left=`${event.clientX-10}px`
    cursor.style.top=`${event.clientY-5}px`
  }
  const show=event=>{
    if(event.pointerType==='touch')return
    area.classList.add('custom-hand-cursor')
    cursor.classList.add('is-visible')
    move(event)
  }
  const hide=()=>{
    area.classList.remove('custom-hand-cursor')
    cursor.classList.remove('is-visible')
  }
  area.addEventListener('pointerenter',show)
  area.addEventListener('pointermove',event=>{if(event.pointerType!=='touch')move(event)})
  area.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch')return
    pressed=true
    show(event)
  })
  area.addEventListener('pointerleave',()=>{if(!pressed)hide()})
  window.addEventListener('pointermove',event=>{if(pressed)move(event)})
  window.addEventListener('pointerup',()=>{if(pressed){pressed=false;if(!area.matches(':hover'))hide()}})
  window.addEventListener('pointercancel',()=>{pressed=false;hide()})
  window.addEventListener('blur',()=>{pressed=false;hide()})
}

function makeSticker(t){
  const card=document.createElement('div')
  card.className='taco-card'
  card.setAttribute('role','button')
  card.tabIndex=0
  const keywords=Array.isArray(t.keywords)?t.keywords:[]
  card.dataset.stickerId=String(t.id).replace(/[^a-z0-9_-]/gi,'-')
  card.setAttribute('aria-label',`${t.title}. Press and drag a sticker corner to reveal: ${keywords.join(', ')}.`)

  const frame=document.createElement('span');frame.className='sticker-frame'
  const back=document.createElement('span');back.className='sticker-under'
  const words=document.createElement('span');words.className='sticker-keywords'
  keywords.forEach(keyword=>{const word=document.createElement('span');word.className='sticker-keyword';word.textContent=keyword;words.append(word)})
  back.append(words)
  const face=document.createElement('span');face.className='sticker-face'
  const image=document.createElement('img');image.className='sticker-image';image.src=t.image;image.alt=`Taco illustration: ${t.title}`;image.loading='lazy'
  const svg=makeSvg('svg',{class:'peel-svg','aria-hidden':'true','focusable':'false'})
  face.append(image,svg);frame.append(back,face)

  const name=document.createElement('span');name.className='taco-name';name.textContent=t.title
  card.append(frame,name)
  return card
}

function render(){
  const mood=moodFromSlider()
  if(mood===displayedMood&&grid.children.length)return
  displayedMood=mood
  const cards=tacos.filter(t=>t.mood===mood).sort((a,b)=>a.order-b.order).map(makeSticker)
  grid.replaceChildren(...cards)
  initStickerPeels(grid)
}
range.addEventListener('input',render)

let snapFrame
function snapMood(){
  cancelAnimationFrame(snapFrame)
  const start=+range.value,target=Math.round(start/25)*25,startTime=performance.now(),duration=220
  const animate=now=>{
    const p=Math.min(1,(now-startTime)/duration),ease=1-Math.pow(1-p,3)
    range.value=start+(target-start)*ease
    render()
    if(p<1)snapFrame=requestAnimationFrame(animate)
  }
  snapFrame=requestAnimationFrame(animate)
}
range.addEventListener('change',snapMood)
range.addEventListener('keyup',snapMood)

document.querySelectorAll('[data-scroll]').forEach(button=>button.addEventListener('click',()=>{
  document.getElementById(button.dataset.scroll)?.scrollIntoView({behavior:'smooth',block:'start'})
}))
document.addEventListener('pointerdown',event=>{if(event.target.closest('.taco-card'))document.body.classList.add('cursor-grabbing')})
for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,()=>document.body.classList.remove('cursor-grabbing'))
render()
try{initDraggableCover()}catch(error){console.error('Cover drag setup failed',error)}
initMoodSliderCursor()
