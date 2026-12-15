import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {drivingHeight,LIMIT} from './terrain'
import type {Vehicle,DriveInput} from './vehicle'

export class CameraRig{
  camera=new T.PerspectiveCamera(49,1,.32,3400)
  tuning={distance:16.6,height:3.25,lookAhead:9.5,velocityLead:.32,follow:4.6,aim:5.6,
    heading:6.4,clearance:.72,fov:49,speedFov:4.5,photoFov:49,goldenDrop:.46,foliageClearance:2.15}
  mode:'chase'|'cockpit'|'free'|'photo'='chase'
  private initialized=false
  private aim=new T.Vector3()
  private back=new T.Vector3()
  private goal=new T.Vector3()
  private target=new T.Vector3()
  private sight=new T.Vector3()
  private pivot=new T.Vector3()
  private lead=new T.Vector3()
  private yaw=0
  private pitch=0
  private orbit=0
  private lookPitch=0
  private chaseYaw=0
  private drag?:{id:number,x:number,y:number}
  constructor(canvas:HTMLCanvasElement,private world:R.World){
    canvas.addEventListener('pointerdown',e=>{
      if(this.drag||e.button!==0)return
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY}
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove',e=>{
      if(this.drag?.id!==e.pointerId)return
      const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y
      if(this.mode==='free'||this.mode==='photo'){
        this.yaw-=dx*.005;this.pitch=T.MathUtils.clamp(this.pitch-dy*.004,-1.49,1.49)
      }else{
        if(this.mode==='chase')this.orbit-=dx*.006
        this.lookPitch=T.MathUtils.clamp(this.lookPitch-dy*.005,-1.1,1.1)
      }
      this.drag.x=e.clientX;this.drag.y=e.clientY
    })
    canvas.addEventListener('lostpointercapture',e=>{
      if(this.drag?.id===e.pointerId)this.drag=undefined
    })
    canvas.addEventListener('wheel',e=>{
      if(this.mode!=='photo')return
      e.preventDefault()
      this.tuning.photoFov=T.MathUtils.clamp(this.tuning.photoFov+Math.sign(e.deltaY)*2,25,80)
    },{passive:false})
  }
  set(mode:CameraRig['mode']){
    this.mode=mode
    const look=this.camera.getWorldDirection(this.sight)
    this.yaw=Math.atan2(-look.x,-look.z);this.pitch=Math.asin(look.y)
    if(mode==='photo')this.tuning.photoFov=this.camera.fov
    this.orbit=0;this.lookPitch=0;this.initialized=false
  }
  compose(x:number,z:number,lift:number,targetX:number,targetZ:number){
    this.camera.position.set(x,drivingHeight(x,z)+lift,z)
    this.camera.lookAt(targetX,drivingHeight(targetX,targetZ)+2.1,targetZ)
    this.set('photo')
  }
  private lens(fov:number,dt:number){
    const c=this.camera
    const next=T.MathUtils.damp(c.fov,fov,5,dt)
    if(Math.abs(next-c.fov)>.013){c.fov=next;c.updateProjectionMatrix()}
  }
  private avoidSolid(eye:T.Vector3){
    const offset=this.sight.subVectors(eye,this.pivot)
    const length=offset.length()
    if(length<.6)return
    offset.divideScalar(length)
    const hit=this.world.castRay(new R.Ray(this.pivot,offset),length,true,R.QueryFilterFlags.EXCLUDE_DYNAMIC)
    if(hit&&hit.toi>.12){
      eye.copy(this.pivot).addScaledVector(offset,Math.max(.44,hit.toi-.31))
    }
  }
  update(car:Vehicle,input:DriveInput&{vertical:number},dt:number,golden=0){
    const c=this.camera,t=this.tuning
    if(this.mode==='free'||this.mode==='photo'){
      const fast=this.mode==='free'?58:13
      this.lens(this.mode==='photo'?t.photoFov:t.fov,dt)
      c.rotation.set(this.pitch,this.yaw,0,'YXZ')
      c.translateZ(-input.throttle*fast*dt)
      c.translateX(input.steer*fast*dt)
      c.position.x=T.MathUtils.clamp(c.position.x,-LIMIT,LIMIT)
      c.position.z=T.MathUtils.clamp(c.position.z,-LIMIT,LIMIT)
      c.position.y=T.MathUtils.clamp(c.position.y+input.vertical*fast*dt,drivingHeight(c.position.x,c.position.z)+.3,1000)
      return
    }
    const pos=car.model.position
    const speed=T.MathUtils.smoothstep(car.speed,6,64)
    this.lens(t.fov+(this.mode==='cockpit'?5:0)+speed*t.speedFov,dt)
    if(this.mode==='cockpit'){
      c.position.copy(this.goal.set(-.32,.94,-.49).applyQuaternion(car.model.quaternion).add(pos))
      c.quaternion.copy(car.model.quaternion)
      c.rotateX(this.lookPitch)
      return
    }
    const desiredYaw=car.yaw()+this.orbit
    const deltaYaw=desiredYaw-this.chaseYaw
    this.chaseYaw=this.initialized?this.chaseYaw+Math.atan2(Math.sin(deltaYaw),Math.cos(deltaYaw))*(1-Math.exp(-dt*t.heading)):desiredYaw
    this.back.set(Math.sin(this.chaseYaw),0,Math.cos(this.chaseYaw))
    const portrait=c.aspect<1.15
    const distance=t.distance*(portrait?.89:1)+speed*.65
    const vehicleBack=this.sight.set(0,0,1).applyQuaternion(car.model.quaternion)
    const horizontal=Math.hypot(vehicleBack.x,vehicleBack.z)
    const grade=T.MathUtils.clamp(vehicleBack.y/Math.max(.5,horizontal),-.65,.65)
    const viewGrade=grade*(vehicleBack.x*this.back.x+vehicleBack.z*this.back.z)/Math.max(.5,horizontal)
    this.goal.copy(pos).addScaledVector(this.back,distance)
    this.goal.y+=t.height*(portrait?.92:1)-t.goldenDrop*golden+distance*viewGrade*.35
    const velocity=car.body.linvel()
    this.lead.set(velocity.x,0,velocity.z).multiplyScalar(t.velocityLead).clampLength(0,5)
    this.target.copy(pos).addScaledVector(this.back,-t.lookAhead).add(this.lead)
    this.target.y+=1.73-t.lookAhead*viewGrade
    this.pivot.copy(pos)
    this.pivot.y=Math.max(pos.y+1.38,drivingHeight(pos.x,pos.z)+t.clearance)
    for(let i=2;i<=11;i++){
      const fraction=i/11
      const x=T.MathUtils.lerp(this.pivot.x,this.goal.x,fraction)
      const z=T.MathUtils.lerp(this.pivot.z,this.goal.z,fraction)
      const floor=drivingHeight(x,z)+t.clearance
      this.goal.y+=Math.max(0,floor-T.MathUtils.lerp(this.pivot.y,this.goal.y,fraction))/fraction
    }
    this.avoidSolid(this.goal)
    c.position.lerp(this.goal,this.initialized?1-Math.exp(-dt*t.follow):1)
    this.avoidSolid(c.position)
    c.position.y=Math.max(c.position.y,drivingHeight(c.position.x,c.position.z)+t.clearance)
    this.aim.lerp(this.target,this.initialized?1-Math.exp(-dt*t.aim):1)
    c.lookAt(this.aim)
    const aimPitch=Math.atan2(this.aim.y-c.position.y,Math.hypot(this.aim.x-c.position.x,this.aim.z-c.position.z))
    c.rotateX(T.MathUtils.clamp(aimPitch+this.lookPitch,-1.45,1.45)-aimPitch)
    this.initialized=true
  }
}
