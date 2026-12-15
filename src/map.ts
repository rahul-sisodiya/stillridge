import {juniperBridge,surveyedTracks} from './backcountry'
import {activeTrial} from './trials'
import {height,LIMIT,surfaceAt} from './terrain'
import {landmarks} from './world-objects'
import type {Progress} from './save'
const cell=128
export const explore=(x:number,z:number)=>Math.floor(x/cell)+':'+Math.floor(z/cell)
const size=550
export class TrailMap{
  private scale=4
  private x=0
  private z=0
  private start?:{x:number,y:number,ox:number,oz:number}
  constructor(private canvas:HTMLCanvasElement,private progress:Progress,private changed:()=>void){
    canvas.width=canvas.height=size
    canvas.addEventListener('wheel',event=>{event.preventDefault();this.zoom(Math.sign(event.deltaY))},{passive:false})
    canvas.addEventListener('pointerdown',e=>{this.start={x:e.clientX,y:e.clientY,ox:this.x,oz:this.z};canvas.setPointerCapture(e.pointerId)})
    canvas.addEventListener('pointermove',e=>{
      if(!this.start)return
      const factor=size/canvas.clientWidth*this.scale
      this.x=this.start.ox-(e.clientX-this.start.x)*factor
      this.z=this.start.oz-(e.clientY-this.start.y)*factor
      this.draw()
    })
    canvas.addEventListener('pointercancel',()=>this.start=undefined)
    canvas.addEventListener('pointerup',e=>{
      if(this.start && Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)<6){
        const r=canvas.getBoundingClientRect()
        this.progress.marker=[Math.max(-LIMIT,Math.min(LIMIT,this.x+((e.clientX-r.left)/r.width-.5)*size*this.scale)),
          Math.max(-LIMIT,Math.min(LIMIT,this.z+((e.clientY-r.top)/r.height-.5)*size*this.scale))]
        this.changed()
      }
      this.start=undefined;this.draw()
    })
  }
  center(){this.x=this.progress.position.x;this.z=this.progress.position.z;this.draw()}
  zoom(direction:number){this.scale=Math.min(18,Math.max(.65,this.scale*1.36**direction));this.draw()}
  draw(){
    const ctx=this.canvas.getContext('2d')
    if(!ctx)return
    const p=this.progress, seen=new Set(p.seen)
    const left=this.x-size*this.scale/2, top=this.z-size*this.scale/2
    const point=(x:number,z:number)=>[(x-left)/this.scale,(z-top)/this.scale] as const
    const palette={grass:'#d5c7a2',dirt:'#bdad8a',rock:'#c6b295',mud:'#ac9e79',sand:'#e1c39a',snow:'#e7dfc5',water:'#94a9a0'}
    ctx.fillStyle='#aa9a7a';ctx.fillRect(0,0,size,size)
    for(let y=0;y<size;y+=4) for(let x=0;x<size;x+=4){
      const wx=left+x*this.scale,wz=top+y*this.scale
      if(!seen.has(explore(wx,wz)))continue
      const h=height(wx,wz), line=Math.floor(h/4)!==Math.floor(height(wx+4*this.scale,wz+4*this.scale)/4)
      ctx.fillStyle=line?'#a09575':palette[surfaceAt(wx,wz)]
      ctx.fillRect(x,y,4,4)
    }
    ctx.strokeStyle='#6b644d33';ctx.lineWidth=1
    for(let i=0;i<=size;i+=55){
      ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,size);ctx.moveTo(0,i);ctx.lineTo(size,i);ctx.stroke()
    }
    ctx.strokeStyle='#8e6b4d'
    ctx.lineWidth=1.35
    ctx.lineCap='round'
    ctx.beginPath()
    for(const track of surveyedTracks)for(let i=1;i<track.length;i++){
      const a=track[i-1],b=track[i]
      if(!seen.has(explore(a.x,a.z))||!seen.has(explore(b.x,b.z)))continue
      ctx.moveTo(...point(a.x,a.z));ctx.lineTo(...point(b.x,b.z))
    }
    ctx.stroke()
    ctx.lineCap='butt'
    const bridge=juniperBridge
    if(seen.has(explore((bridge.west+bridge.east)/2,bridge.z))){
      const [ax,y]=point(bridge.west,bridge.z),[bx]=point(bridge.east,bridge.z)
      ctx.strokeStyle='#6d5038';ctx.lineWidth=2.4
      ctx.beginPath();ctx.moveTo(ax,y);ctx.lineTo(bx,y);ctx.stroke()
      ctx.lineWidth=1
    }
    ctx.font='13px Georgia';ctx.textBaseline='bottom'
    for(const l of landmarks)if(p.found.includes(l.id)){
      const [x,y]=point(l.x,l.z)
      ctx.fillStyle='#343b33';ctx.fillRect(x-3,y-3,6,6);ctx.fillText(l.name,x+8,y-4)
    }
    const challenge=activeTrial(p.trial)
    if(challenge){
      const [gx,gy]=point(...challenge.gate)
      ctx.save()
      ctx.translate(gx,gy);ctx.rotate(Math.PI/4)
      ctx.fillStyle='#a85e28';ctx.fillRect(-4,-4,8,8)
      ctx.restore()
      ctx.fillStyle='#573f29';ctx.fillText('Gate '+(challenge.next+1),gx+11,gy-3)
    }
    if(p.marker){
      const [x,y]=point(...p.marker)
      ctx.strokeStyle='#a64d25';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.stroke()
    }
    const [x,y]=point(p.position.x,p.position.z)
    ctx.save();ctx.translate(x,y);ctx.rotate(-p.position.yaw)
    ctx.fillStyle='#313e37';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(-6,7);ctx.lineTo(0,4);ctx.lineTo(6,7);ctx.closePath();ctx.fill();ctx.restore()
  }
}
