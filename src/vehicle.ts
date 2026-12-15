import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {paintedSign} from './decals'
import {drivingHeight,drivingSurfaceAt,LIMIT,surfaces,type Surface} from './terrain'

export const rigs = [
  {name:'Cairn 76',kind:'Utility pickup',mass:1500,wheelbase:2.65,width:1.82,torque:425,gearing:4.05},
  {name:'Alder 82',kind:'Expedition wagon',mass:1735,wheelbase:2.78,width:1.96,torque:500,gearing:3.78},
  {name:'Traverse 71',kind:'Long-wheelbase rig',mass:2110,wheelbase:3.25,width:2.02,torque:650,gearing:4.32},
  {name:'Pika 68',kind:'Compact hill-climber',mass:1050,wheelbase:2.03,width:1.58,torque:290,gearing:4.65},
]
export const paints=['#d58039','#748465','#bdc3bc','#7c534a','#48687d']
export const defaults = {rig:0, tire:'All-terrain', height:.33, stiffness:25, gearing:1, differential:false, rack:true, paint:paints[0], drive:'4WD', assist:true}
export type Setup = typeof defaults
export type DriveInput = {throttle:number,steer:number,brake:boolean}
const dark = new T.MeshStandardMaterial({color:0x222826,roughness:.92})
const trim = new T.MeshStandardMaterial({color:0xa3a59a,metalness:.28,roughness:.53})
const glass = new T.MeshStandardMaterial({color:0x344d4c,metalness:.15,roughness:.32})
const red = new T.MeshStandardMaterial({color:0xa62c17,emissive:0x8b1b09,emissiveIntensity:.39})
const lamp = new T.MeshStandardMaterial({color:0xf9deb3,emissive:0xffcf8a,emissiveIntensity:.3})
const box = new T.BoxGeometry(1,1,1)
const rounded = new RoundedBoxGeometry(1,1,1,1,.073)
const rubber = new T.CylinderGeometry(1,1,1,24)
const amber = new T.MeshStandardMaterial({color:0xd89132,roughness:.37})
const cargo = new T.MeshStandardMaterial({color:0x829067,roughness:.95})
const plate = new T.MeshStandardMaterial({map:paintedSign(256,96,ctx=>{
  ctx.fillStyle='#e5d7ac';ctx.fillRect(0,0,256,96)
  ctx.strokeStyle='#2c473f';ctx.lineWidth=5;ctx.strokeRect(6,6,244,84)
  ctx.fillStyle='#2c473f';ctx.textAlign='center';ctx.font='bold 15px sans-serif'
  ctx.fillText('JUNIPER DISTRICT',128,23)
  ctx.font='bold 47px monospace';ctx.fillText('SR  047',128,72)
}),roughness:.66})
const haloSize=32
const haloPixels=new Uint8Array(haloSize*haloSize*4)
for(let i=0;i<haloSize*haloSize;i++){
  const x=(i%haloSize+.5)/haloSize*2-1,y=(Math.floor(i/haloSize)+.5)/haloSize*2-1
  const alpha=(1-T.MathUtils.smoothstep(Math.hypot(x,y),0,1))**2
  haloPixels.set([255,255,255,Math.round(alpha*255)],i*4)
}
const headlightHalo=new T.DataTexture(haloPixels,haloSize,haloSize)
headlightHalo.magFilter=T.LinearFilter
headlightHalo.minFilter=T.LinearFilter
headlightHalo.needsUpdate=true
const rimTint=new T.Color('#829ab8')
const plateGeometry=new T.PlaneGeometry(1,1)
const windowSheen=new T.MeshStandardMaterial({color:0x748887,roughness:.43,metalness:.18})
const wheelRadius=.47
const flareShape=new T.Shape()
const flareRadius=.53
flareShape.absarc(0,0,flareRadius+.079,0,Math.PI,false)
flareShape.absarc(0,0,flareRadius,Math.PI,0,true)
flareShape.closePath()
const flare = new T.ExtrudeGeometry(flareShape,{depth:.07,bevelEnabled:false,curveSegments:12})
const forward=new T.Vector3(0,0,-1)
const up=new T.Vector3(0,1,0)
const ratios=[3.72,2.19,1.51,1.12,.86]
const identity={x:0,y:0,z:0,w:1}
const clamp=T.MathUtils.clamp
const damp=T.MathUtils.damp
const tuneDefaults={
  travel:.32,compression:3.8,damping:4.7,maxForce:14500,antiRoll:2600,
  steering:.53,steerResponse:4.5,steerReturn:6.5,steerSpeed:33,hillHold:21,hillRelease:.58,gripRecovery:12,tractionLimit:.76,
  throttleRise:6.5,throttleFall:8,brakeResponse:9,brake:34,handbrake:72,engineBrake:2.1,
  traction:1,rollDrag:1,power:1.48,speedTorque:.4,lowRatio:3.45,climbTorque:.9,climbGrip:2.4,topSpeed:60,lowSpeed:52,reverseSpeed:24,
  upshift:4150,downshift:1650,shiftSeconds:.15,waterDrag:.84,massScale:1,centerOfMass:-.26,
  linearDamping:.065,angularDamping:.36,recoveryCooldown:.7,
}


export class Vehicle {
  model=new T.Group()
  body:R.RigidBody
  controller:R.DynamicRayCastVehicleController
  private wheels:T.Group[]=[]
  private anchors:T.Vector3[]=[]
  private previousPosition=new T.Vector3()
  private previousRotation=new T.Quaternion()
  private previousWheels:number[][]=[]
  private currentWheels:number[][]=[]
  private paint:T.MeshStandardMaterial
  private rimLight={value:0}
  private lightGlare=new T.SpriteMaterial({map:headlightHalo,color:0xffd6a0,
    transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending})
  private brakeLens=red.clone()
  private reverseLens=new T.MeshStandardMaterial({color:0xd4d4b8,emissive:0xffeec6,emissiveIntensity:0})
  private cabin=new T.Group()
  private rollbar=new T.Group()
  private dash=new T.Group()
  private currentRotation=new T.Quaternion()
  private steeringWheel=new T.Mesh(new T.TorusGeometry(.146,.021,6,14),dark)
  lights:T.SpotLight[]=[]
  tuning={...tuneDefaults}
  surfaces=Object.fromEntries(Object.entries(surfaces).map(([key,value])=>[key,{...value}])) as typeof surfaces
  private chassisCollider:R.Collider
  private throttle=0
  private service=0
  private directionBraking=false
  private driveDirection=0
  private parking=0
  private shift=0
  private recovery=0
  private direction=new T.Vector3()
  private chassisUp=new T.Vector3()
  private offset=new T.Vector3()
  private pointVelocity=new T.Vector3()
  private axle=new T.Vector3()
  private pitchAxis=new T.Vector3()
  private wheelGrip=new Float32Array(4)
  private wheelDrag=new Float32Array(4)
  private wheelCapacity=new Float32Array(4)
  private driveCapacity=new Float32Array(4)
  private wheelEngagement=new Float32Array(4)
  private holdTime=0
  hillAssist=0
  driveGrip=0
  lateralSlip=0
  low=false
  speed=0
  rpm=800
  gear='N'
  surface:Surface='dirt'
  load=0
  private steer=0
  private gearIndex=0
  constructor(private scene:T.Scene,private world:R.World,public setup:Setup,position:{x:number,y:number,z:number},yaw:number){
    const id=rigs[setup.rig] ? setup.rig : 0
    const rig=rigs[id], w=rig.width, length=rig.wheelbase+1.21
    this.paint=new T.MeshStandardMaterial({color:setup.paint,roughness:.38,metalness:.15})
    this.paint.onBeforeCompile=shader=>{
      shader.uniforms.rimLight=this.rimLight
      shader.uniforms.rimTint={value:rimTint}
      shader.fragmentShader='uniform float rimLight;\nuniform vec3 rimTint;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);
        outgoingLight+=rimTint*rimLight*edge*(.55+.45*max(0.,normal.y));
        #include <opaque_fragment>
        `)
    }
    this.body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x,position.y,position.z)
      .setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw))
      .setLinearDamping(.065).setAngularDamping(.32).setCcdEnabled(true))
    this.chassisCollider=world.createCollider(R.ColliderDesc.cuboid(w*.47,.31,length*.48).setTranslation(0,.09,0)
      .setMassProperties(rig.mass,{x:0,y:-.26,z:0},{x:rig.mass*1.02,y:rig.mass*1.17,z:rig.mass*.38},{x:0,y:0,z:0,w:1}),this.body)
    this.updateChassis()
    this.controller=world.createVehicleController(this.body)
    this.controller.indexUpAxis=1
    this.controller.setIndexForwardAxis=2
    const add=(material:T.Material,x:number,y:number,z:number,a:number,b:number,c:number,parent=this.model)=>{
      const mesh=new T.Mesh(material===this.paint||material===cargo?rounded:box,material)
      mesh.position.set(x,y,z);mesh.scale.set(a,b,c);mesh.castShadow=true;mesh.receiveShadow=true
      parent.add(mesh);return mesh
    }
    add(dark,0,-.09,0,w*.95,.29,length*.91)
    add(this.paint,0,.23,0,w,.56,length)
    add(this.paint,0,.56,-length*.34,w*.94,.16,length*.27)
    const pickup=id===0, cabLength=pickup?1.19:length*.62, cabZ=pickup?-.3:.21
    this.model.add(this.cabin,this.rollbar,this.dash)
    add(this.paint,0,.77,cabZ,w*.92,.66,cabLength,this.cabin)
    const frontWindow=cabZ-cabLength/2
    add(dark,0,.553,frontWindow,w*.92,.13,.2,this.dash)
    for(const sign of [-1,1]){
      add(this.paint,sign*w*.43,.85,frontWindow,.07,.63,.09,this.dash)
    }
    const steeringWheel=this.steeringWheel
    steeringWheel.position.set(-.32,.65,frontWindow+.20)
    steeringWheel.rotation.x=-.52
    this.dash.add(steeringWheel)
    this.dash.visible=false
    add(dark,0,1.13,cabZ,w*.95,.12,cabLength+.13,this.cabin)
    add(glass,0,.87,cabZ-cabLength/2-.013,w*.79,.41,.035,this.cabin)
    add(glass,0,.88,cabZ+cabLength/2+.012,w*.74,.36,.035,this.cabin)
    if(pickup){
      add(dark,0,.52,length*.29,w*.79,.035,length*.35)
      for(let i=-3;i<=3;i++)add(dark,i*w*.10,.548,length*.28,.046,.025,length*.34)
      add(this.paint,0,.63,length*.465,w*.94,.26,.12)
      for(const side of [-1,1])add(this.paint,side*w*.451,.62,length*.28,.13,.22,length*.38)
    }
    const tailZ=length*.5
    add(dark,0,.43,tailZ+.026,w*.62,.027,.023)
    add(trim,0,.43,tailZ+.047,.21,.045,.041)
    add(windowSheen,0,1.018,cabZ+cabLength/2+.032,w*.69,.032,.011,this.cabin)
    const registration=new T.Mesh(plateGeometry,plate)
    registration.position.set(0,.244,tailZ+.078)
    registration.scale.set(.49,.184,1)
    this.model.add(registration)
    add(lamp,0,.356,tailZ+.063,.167,.03,.038)
    add(dark,0,-.075,tailZ+.09,.13,.13,.18)
    add(trim,0,-.009,tailZ+.196,.067,.064,.067)
    for(const sign of [-1,1]){
      add(glass,sign*w*.464,.87,cabZ,.033,.41,cabLength*.81,this.cabin)
      add(this.paint,sign*w*.484,.86,cabZ,.042,.48,.076,this.cabin)
      add(dark,sign*w*.489,.59,cabZ+.28,.025,.032,.18)
      add(dark,sign*(w*.5+.12),.8,cabZ-.45,.24,.075,.17)
      add(dark,sign*w*.382,.26,tailZ+.009,.28,.246,.046)
      add(this.brakeLens,sign*w*.382,.295,tailZ+.039,.227,.141,.032)
      add(this.reverseLens,sign*w*.29,.201,tailZ+.042,.082,.046,.034)
      add(amber,sign*w*.382,.201,tailZ+.040,.221,.046,.036)
      add(trim,sign*w*.37,.245,tailZ+.059,.21,.013,.014)
      add(dark,sign*w*.51,-.025,0,.15,.105,rig.wheelbase*.57)
      add(trim,sign*w*.527,-.005,0,.12,.028,rig.wheelbase*.55)
      add(trim,sign*(w*.5+.12),.804,cabZ-.363,.178,.052,.019)
      add(dark,sign*w*.522,-.17,rig.wheelbase*.5+.47,.32,.35,.04)
      add(lamp,sign*w*.373,.33,-length*.506,.28,.235,.045)
      const light=new T.SpotLight(0xffdcaa,0,78,.36,.43)
      light.position.set(sign*w*.37,.37,-length*.53)
      light.target.position.set(sign*w*.47,-.67,-26)
      this.model.add(light,light.target);this.lights.push(light)
      const glow=new T.Sprite(this.lightGlare)
      glow.position.set(sign*w*.373,.33,-length*.506-.048)
      glow.scale.set(1.05,.84,1)
      this.model.add(glow)
      if(setup.rack){
        add(trim,sign*w*.36,1.29,cabZ,.045,.08,cabLength+.17,this.rollbar)
        add(dark,sign*w*.36,1.19,cabZ,.12,.07,cabLength,this.rollbar)
      }
      for(const end of [-1,1]){
        const x=sign*w*.51,z=end*rig.wheelbase/2
        const fender=new T.Mesh(flare,dark)
        fender.rotation.y=sign*Math.PI/2
        fender.position.set(sign*w*.5,-.245,z)
        fender.castShadow=true
        this.model.add(fender)
        const pivot=new T.Group(), spin=new T.Group()
        pivot.add(spin);this.model.add(pivot);this.wheels.push(pivot)
        this.anchors.push(new T.Vector3(x,0,z))
        this.controller.addWheel({x,y:0,z},{x:0,y:-1,z:0},{x:1,y:0,z:0},setup.height,wheelRadius)
        const tire=new T.Mesh(rubber,dark)
        tire.scale.set(wheelRadius,.31,wheelRadius);tire.rotation.z=Math.PI/2;tire.castShadow=true;spin.add(tire)
        const rim=new T.Mesh(rubber,trim)
        rim.scale.set(.235,.02,.235);rim.rotation.z=Math.PI/2;rim.position.x=sign*.16;spin.add(rim)
        const hub=new T.Mesh(rubber,dark)
        hub.rotation.z=Math.PI*.5;hub.scale.set(.139,.045,.139);hub.position.x=sign*.182
        spin.add(hub)
        for(let bolt=0;bolt<5;bolt++){
          const angle=bolt*Math.PI*2/5
          add(trim,sign*.203,Math.sin(angle)*.092,Math.cos(angle)*.092,.019,.031,.031,spin).castShadow=false
        }
        const treadCount=setup.tire==='Road'?20:setup.tire==='Mud'?10:14
        const treads=new T.InstancedMesh(box,dark,treadCount)
        const tread=new T.Object3D()
        for(let i=0;i<treadCount;i++){
          const a=i*Math.PI*2/treadCount
          tread.position.set(0,Math.cos(a)*(wheelRadius-.004),Math.sin(a)*(wheelRadius-.004))
          tread.rotation.x=a;tread.scale.set(.33,setup.tire==='Mud'?.065:.027,setup.tire==='Road'?.048:.095);tread.updateMatrix()
          treads.setMatrixAt(i,tread.matrix)
        }
        spin.add(treads)
      }
    }
    add(dark,0,.07,length*.51,w*1.05,.18,.18)
    add(dark,0,.07,-length*.51,w*1.05,.19,.19)
    add(dark,0,.32,-length*.505,w*.49,.25,.055)
    for(let i=-2;i<=2;i++) add(trim,i*w*.078,.32,-length*.525,.033,.195,.027)
    add(dark,0,.244,tailZ+.061,.54,.208,.023)
    const exhaust=new T.Mesh(rubber,trim)
    exhaust.rotation.x=Math.PI/2;exhaust.scale.set(.055,.154,.055)
    exhaust.position.set(w*.346,-.097,tailZ+.028);this.model.add(exhaust)
    if(!pickup){
      const spare=new T.Mesh(rubber,dark)
      spare.rotation.x=Math.PI*.5;spare.scale.set(.345,.24,.345)
      spare.position.set(w*.16,.69,tailZ+.149);spare.castShadow=true;this.model.add(spare)
      const rim=new T.Mesh(rubber,trim)
      rim.rotation.x=Math.PI*.5;rim.scale.set(.177,.027,.177)
      rim.position.set(w*.16,.69,tailZ+.275);this.model.add(rim)
      registration.position.x=-w*.17
    }
    if(setup.rack){
      const bag=add(cargo,-w*.19,1.36,cabZ+.15,w*.33,.23,cabLength*.51,this.rollbar)
      bag.rotation.y=.065
      for(const k of [-1,1])add(dark,-w*.19,1.48,cabZ+.15+k*cabLength*.15,w*.32,.018,.044,this.rollbar)
      add(dark,w*.24,1.321,cabZ+.05,.22,.088,cabLength*.61,this.rollbar)
      add(trim,w*.24,1.372,cabZ+.05,.164,.022,cabLength*.56,this.rollbar)
    }
    if(setup.rack) for(let i=-2;i<=2;i++) add(dark,0,1.245,cabZ+i*cabLength/5,w*.78,.045,.052,this.rollbar)
    this.scene.add(this.model)
    this.capture()
    this.currentWheels=this.anchors.map(()=>[setup.height,0,0])
    this.previousWheels=this.currentWheels
    this.render(1)
  }
  private capture(){
    this.previousPosition.copy(this.body.translation())
    this.previousRotation.copy(this.body.rotation())
  }
  updateChassis(){
    const rig=rigs[this.setup.rig]
    const mass=rig.mass*this.tuning.massScale
    this.chassisCollider.setMassProperties(mass,{x:0,y:this.tuning.centerOfMass,z:0},
      {x:mass*1.02,y:mass*1.17,z:mass*.38},identity)
    this.body.recomputeMassPropertiesFromColliders()
    this.body.setLinearDamping(this.tuning.linearDamping)
    this.body.setAngularDamping(this.tuning.angularDamping)
  }
  step(input:DriveInput,dt:number){
    this.capture()
    this.previousWheels=this.currentWheels
    const tune=this.tuning, controller=this.controller
    this.recovery=Math.max(0,this.recovery-dt)
    this.shift=Math.max(0,this.shift-dt)
    const vel=this.body.linvel(), p=this.body.translation(), omega=this.body.angvel()
    this.direction.copy(forward).applyQuaternion(this.previousRotation)
    this.chassisUp.copy(up).applyQuaternion(this.previousRotation)
    const speed=this.direction.dot(vel), kmh=Math.abs(speed)*3.6
    this.speed=Math.hypot(vel.x,vel.z)*3.6
    this.surface=drivingSurfaceAt(p.x,p.y,p.z)
    const rawPedal=clamp(input.throttle,-1,1)
    const pedal=Math.abs(rawPedal)>.03?rawPedal:0
    const requestedDirection=Math.sign(pedal)
    const grade=this.direction.y
    const climbing=pedal*grade>0
    const onGrade=Math.abs(grade)>.07&&this.chassisUp.y>.51
    const holdEligible=onGrade&&Math.abs(speed)<1.1
    const holdingAtRest=holdEligible&&(Math.abs(pedal)<.025||input.brake)
    if(holdingAtRest)this.holdTime=tune.hillRelease
    else if(!holdEligible||(Math.abs(pedal)>.025&&!climbing))this.holdTime=0
    else this.holdTime=Math.max(0,this.holdTime-dt)
    this.hillAssist=0
    const opposingSpeed=-requestedDirection*speed
    const changingDirection=requestedDirection!==this.driveDirection
    const reversingDrive=this.driveDirection===-requestedDirection
    // Brake for a deliberate direction change. If gravity rolls the car
    // downhill against the selected gear, keep applying uphill torque.
    const needsBrake=requestedDirection!==0&&(
      this.directionBraking&&!changingDirection
        ?opposingSpeed>.17
        :opposingSpeed>1.05&&(reversingDrive||!climbing)
    )
    this.directionBraking=needsBrake
    if(requestedDirection!==0&&changingDirection){
      this.throttle=0
      this.gearIndex=0
      this.shift=0
    }
    if(requestedDirection!==0)this.driveDirection=requestedDirection
    else if(kmh<.9)this.driveDirection=0
    const request=needsBrake?0:Math.abs(pedal)
    const throttleRate=request>this.throttle?tune.throttleRise:tune.throttleFall
    this.throttle=damp(this.throttle,request,throttleRate,dt)
    this.service=damp(this.service,needsBrake?Math.max(.88,Math.abs(pedal)):0,tune.brakeResponse,dt)
    this.parking=damp(this.parking,Number(input.brake),tune.brakeResponse*1.5,dt)
    this.load=this.throttle
    const reverse=this.driveDirection<0
    const climbLoad=climbing&&this.chassisUp.y>.35?T.MathUtils.smoothstep(Math.abs(grade),.10,.65):0
    const uphillGrip=1+(tune.climbGrip-1)*climbLoad*(1-T.MathUtils.smoothstep(kmh,22,45))
    const rig=rigs[this.setup.rig]
    const final=rig.gearing*this.setup.gearing*(this.low?tune.lowRatio:1)
    const rpmPerKmh=60/(3.6*2*Math.PI*wheelRadius)
    if(this.driveDirection>0&&speed>0&&this.shift===0&&this.load>.18){
      const measured=kmh*final*ratios[this.gearIndex]*rpmPerKmh
      const nextRatio=ratios[Math.min(this.gearIndex+1,ratios.length-1)]/ratios[this.gearIndex]
      const downshift=tune.downshift+climbLoad*640
      const shiftUp=measured>tune.upshift+climbLoad*430&&(!climbing||measured*nextRatio>downshift+460)
      const next=clamp(this.gearIndex+(shiftUp?1:measured<downshift?-1:0),0,ratios.length-1)
      if(next!==this.gearIndex){this.gearIndex=next;this.shift=tune.shiftSeconds}
    }
    if(kmh<1.4)this.gearIndex=0
    const ratio=reverse?3.43:ratios[this.gearIndex]
    const targetRpm=clamp(kmh*final*ratio*rpmPerKmh+this.load*900,790,5050)
    this.rpm=damp(this.rpm,targetRpm,8,dt)
    this.gear=this.driveDirection===0?'N':reverse?'R':String(this.gearIndex+1)
    this.brakeLens.emissiveIntensity=this.parking>.18||this.service>.12?2.85:.39
    this.reverseLens.emissiveIntensity=this.gear==='R'?1.25:0
    const engineCurve=.76+.24*Math.sin(clamp((this.rpm-580)/4500,0,1)*Math.PI)
    const highRangeBoost=requestedDirection>0&&!this.low?tune.speedTorque*T.MathUtils.smoothstep(kmh,12,65):0
    const climbBoost=tune.climbTorque*climbLoad*(1-T.MathUtils.smoothstep(kmh,8,42))
    const torque=rig.torque*engineCurve*tune.power*(1+climbBoost+highRangeBoost)
    const gearingLimit=reverse?tune.reverseSpeed:this.low?tune.lowSpeed:tune.topSpeed
    const limit=this.surface==='water'?Math.min(28,gearingLimit):gearingLimit
    const shiftCut=this.shift>0?T.MathUtils.lerp(.38,.68,climbLoad):1
    const drivenKmh=Math.max(0,requestedDirection*speed*3.6)
    const speedTaper=reverse||this.low||this.surface==='water'?8:2
    const force=needsBrake||!requestedDirection?0:requestedDirection*this.throttle*torque*ratio*final*.74/wheelRadius*shiftCut*clamp((limit-drivenKmh)/speedTaper,0,1)
    const assist=this.setup.assist?1/(1+this.speed/tune.steerSpeed):1
    const targetSteer=-input.steer*tune.steering*assist
    this.steer=damp(this.steer,targetSteer,Math.abs(input.steer)>.01?tune.steerResponse:tune.steerReturn,dt)

    const nominalLoad=this.body.mass()*9.81/4
    let liftSum=0
    let uphillContacts=0
    this.lateralSlip=0
    for(let i=0;i<4;i++){
      const front=i%2===0
      const hit=controller.wheelIsInContact(i)?controller.wheelContactPoint(i):null
      const normal=hit&&controller.wheelContactNormal(i)
      if(normal&&climbLoad>0){
        liftSum+=requestedDirection*this.direction.dot(normal)
        uphillContacts++
      }
      this.offset.copy(this.anchors[i]).applyQuaternion(this.previousRotation).add(this.previousPosition)
      const contact=hit??this.offset
      const surface=drivingSurfaceAt(contact.x,contact.y,contact.z), material=this.surfaces[surface]
      const tire=this.setup.tire==='Mud'?(surface==='mud'||surface==='sand'?1.34:.91)
        :this.setup.tire==='Road'?(surface==='dirt'||surface==='rock'?1.08:.73):1
      this.offset.set(contact.x-p.x,contact.y-p.y,contact.z-p.z)
      this.pointVelocity.crossVectors(omega,this.offset).add(vel)
      this.axle.set(1,0,0).applyAxisAngle(up,front?this.steer:0).applyQuaternion(this.previousRotation)
      const sideSpeed=Math.abs(this.axle.dot(this.pointVelocity))
      const slip=hit?clamp((sideSpeed-.45)/5,0,1):0
      this.lateralSlip=Math.max(this.lateralSlip,slip)
      const loose=surface==='mud'||surface==='snow'||surface==='sand'?1:surface==='dirt'?.72:.36
      const rearLock=front?0:this.parking
      const load=hit?Math.max(0,controller.wheelSuspensionForce(i)??0):0
      const coefficient=material.grip*tire*tune.traction*(1-slip*loose*.25)
      this.wheelGrip[i]=hit?load*coefficient:0
      this.wheelEngagement[i]=hit?damp(this.wheelEngagement[i],1,tune.gripRecovery,dt):0
      // Cap the load used for drive allocation so a landing impulse does not become extra traction.
      const capacity=Math.min(load,nominalLoad*1.65)*coefficient*tune.tractionLimit*uphillGrip
      this.wheelCapacity[i]=hit?damp(this.wheelCapacity[i],capacity,capacity>this.wheelCapacity[i]?tune.gripRecovery:22,dt):0
      controller.setWheelSteering(i,front?this.steer:0)
      const driven=this.setup.drive==='4WD'||this.setup.drive===(front?'FWD':'RWD')
      const powerSlip=driven?clamp(Math.abs(force)/6800,0,1):0
      controller.setWheelFrictionSlip(i,coefficient*uphillGrip)
      controller.setWheelSideFrictionStiffness(i,(1.04-slip*loose*.29)*(1-rearLock*.71)*(1-powerSlip*loose*.25))
      this.wheelDrag[i]=material.roll*tune.rollDrag
      const coast=(1-this.load)*tune.engineBrake*(this.low?1.55:1)
      const hold=!onGrade&&Math.abs(pedal)<.02?tune.hillHold*(1-T.MathUtils.smoothstep(kmh,.8,4.5)):0
      controller.setWheelBrake(i,coast+hold+this.service*tune.brake+rearLock*tune.handbrake)
      controller.setWheelSuspensionRestLength(i,this.setup.height)
      controller.setWheelSuspensionStiffness(i,this.setup.stiffness)
      controller.setWheelSuspensionCompression(i,tune.compression)
      controller.setWheelSuspensionRelaxation(i,tune.damping)
      controller.setWheelMaxSuspensionTravel(i,tune.travel)
      controller.setWheelMaxSuspensionForce(i,tune.maxForce)
    }
    const drivenWheels=this.setup.drive==='4WD'?4:2
    const rearDrive=1-T.MathUtils.smoothstep(this.parking,.14,.68)
    const canDrive=(index:number)=>this.setup.drive==='4WD'||this.setup.drive===(index%2===0?'FWD':'RWD')
    const budget=(index:number)=>canDrive(index)?this.wheelCapacity[index]*this.wheelEngagement[index]*(index%2===0?1:rearDrive):0
    for(let i=0;i<4;i++){
      const available=budget(i)
      const other=budget((i+2)%4)
      this.driveCapacity[i]=this.setup.differential?available:Math.min(available,other+(available-other)*.37)
    }
    const frontBudget=this.driveCapacity[0]+this.driveCapacity[2]
    const rearBudget=this.driveCapacity[1]+this.driveCapacity[3]
    const totalBudget=frontBudget+rearBudget
    // Ease off when the chassis pitches above the contact plane to keep
    // short-wheelbase rigs from lifting their uphill wheels under power.
    const noseLift=liftSum/Math.max(uphillContacts,1)
    const requestedForce=Math.abs(force)*(1-T.MathUtils.smoothstep(noseLift,.035,.16))
    let deliveredForce=0
    for(let i=0;i<4;i++){
      const front=i%2===0
      const axleBudget=front?frontBudget:rearBudget
      const capacity=this.driveCapacity[i]
      // Split the 4WD demand across axles by usable grip. Open axle differentials
      // still limit side-to-side delivery when a wheel is unloaded.
      const requested=this.setup.differential
        ?requestedForce*capacity/Math.max(totalBudget,1)
        :this.setup.drive==='4WD'
          ?requestedForce*axleBudget/Math.max(totalBudget,1)*.5
          :requestedForce*.5*Number(canDrive(i))
      const output=Math.min(requested,capacity)
      deliveredForce+=output
      controller.setWheelEngineForce(i,output*Math.sign(force))
    }
    this.driveGrip=requestedForce>50?clamp(deliveredForce/requestedForce,0,1):0
    controller.updateVehicle(dt, R.QueryFilterFlags.EXCLUDE_DYNAMIC)
    if(uphillContacts>=2&&force!==0&&noseLift>.025){
      // Correct excess pitch relative to the slope while the tires have support.
      this.pitchAxis.crossVectors(this.direction,this.chassisUp).multiplyScalar(requestedDirection)
      const liftRate=Math.max(0,this.pitchAxis.dot(this.body.angvel()))
      const correction=Math.min(7,30*(noseLift-.025)+4*liftRate)*climbLoad
      this.body.applyTorqueImpulse(this.pitchAxis.multiplyScalar(-correction*this.body.mass()*dt),true)
    }
    if((holdingAtRest||this.holdTime>0)&&tune.hillHold>0&&!needsBrake){
      let grounded=0
      let support=0
      for(let i=0;i<4;i++)if(controller.wheelIsInContact(i)){
        grounded++
        support+=this.wheelGrip[i]
      }
      if(grounded>=2){
        const uphill=Math.sign(grade)
        const downhillSpeed=-uphill*this.direction.dot(this.body.linvel())
        const strength=holdingAtRest?1:T.MathUtils.smoothstep(this.holdTime,0,tune.hillRelease)
        const gravityLoad=this.body.mass()*Math.abs(grade)*9.81
        const impulse=Math.min(support*.66*dt,tune.hillHold*grounded,
          Math.max(0,(downhillSpeed+.5*9.81*Math.abs(grade)*dt)*this.body.mass()))*strength
        if(impulse>.02){
          this.body.applyImpulse(this.pointVelocity.copy(this.direction).multiplyScalar(uphill*impulse),true)
          this.hillAssist=clamp(impulse/(gravityLoad*dt),0,1)
        }
      }
    }
    const rollingVelocity=this.direction.dot(this.body.linvel())
    if(Math.abs(rollingVelocity)>.015){
      const maxImpulse=Math.abs(rollingVelocity)*this.body.mass()/4
      for(let i=0;i<4;i++){
        const hit=controller.wheelIsInContact(i)?controller.wheelContactPoint(i):null
        if(!hit)continue
        const load=controller.wheelSuspensionForce(i)??0
        const drag=Math.min(maxImpulse,load*this.wheelDrag[i]*(.019+.00072*kmh)*dt)
        this.body.applyImpulseAtPoint(
          this.pointVelocity.copy(this.direction).multiplyScalar(-Math.sign(rollingVelocity)*drag),hit,true)
      }
    }
    for(const left of [0,1]){
      const right=left+2
      if(!controller.wheelIsInContact(left)||!controller.wheelIsInContact(right))continue
      const leftLength=controller.wheelSuspensionLength(left)??this.setup.height
      const rightLength=controller.wheelSuspensionLength(right)??this.setup.height
      const impulse=clamp((rightLength-leftLength)*tune.antiRoll*dt,-34,34)
      if(Math.abs(impulse)<.1)continue
      this.offset.copy(this.anchors[left]).applyQuaternion(this.previousRotation).add(this.previousPosition)
      this.body.applyImpulseAtPoint(this.pointVelocity.copy(this.chassisUp).multiplyScalar(impulse),this.offset,true)
      this.offset.copy(this.anchors[right]).applyQuaternion(this.previousRotation).add(this.previousPosition)
      this.body.applyImpulseAtPoint(this.pointVelocity.copy(this.chassisUp).multiplyScalar(-impulse),this.offset,true)
    }
    this.currentWheels=this.anchors.map((_,i)=>[controller.wheelSuspensionLength(i)??this.setup.height,
      controller.wheelRotation(i)??0,i%2===0?this.steer:0])
    if(this.surface==='water'){
      const drag=this.body.mass()*(1-Math.exp(-tune.waterDrag*dt))
      this.body.applyImpulse({x:-vel.x*drag,y:0,z:-vel.z*drag},true)
    }
    if(Math.abs(p.x)>LIMIT-2 || Math.abs(p.z)>LIMIT-2 || p.y < -100) this.recover(true)
  }
  render(alpha:number){
    this.model.position.copy(this.previousPosition).lerp(this.body.translation(),alpha)
    this.model.quaternion.copy(this.previousRotation).slerp(this.currentRotation.copy(this.body.rotation()),alpha)
    this.wheels.forEach((wheel,i)=>{
      const a=this.previousWheels[i],b=this.currentWheels[i]
      wheel.position.copy(this.anchors[i])
      wheel.position.y-=T.MathUtils.lerp(a[0],b[0],alpha)
      wheel.rotation.y=T.MathUtils.lerp(a[2],b[2],alpha)
      wheel.children[0].rotation.x=T.MathUtils.lerp(a[1],b[1],alpha)
    })
  }
  setLighting(headlights:number,glow:number,rim:number){
    for(const light of this.lights)light.intensity=headlights
    this.lightGlare.opacity=headlights>0?glow:0
    this.rimLight.value=rim
  }
  setCockpit(active:boolean){
    this.cabin.visible=this.rollbar.visible=!active
    this.dash.visible=active
  }
  yaw(){
    const vector=forward.clone().applyQuaternion(this.body.rotation())
    return Math.atan2(-vector.x,-vector.z)
  }
  recover(force=false){
    if(!force&&this.recovery>0)return false
    const p=this.body.translation(),x=T.MathUtils.clamp(p.x,-LIMIT+12,LIMIT-12),z=T.MathUtils.clamp(p.z,-LIMIT+12,LIMIT-12)
    this.stage(x,z,this.yaw())
    this.recovery=this.tuning.recoveryCooldown
    return true
  }
  stage(x:number,z:number,yaw:number){
    this.throttle=this.service=this.parking=this.steer=this.shift=0
    this.directionBraking=false
    this.driveDirection=0
    this.holdTime=this.hillAssist=this.driveGrip=0
    this.wheelCapacity.fill(0)
    this.wheelEngagement.fill(0)
    this.speed=this.load=this.gearIndex=0
    this.gear='N'
    this.body.setTranslation({x,y:drivingHeight(x,z)+1.16,z},true)
    this.body.setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),true)
    this.body.setLinvel({x:0,y:0,z:0},true);this.body.setAngvel({x:0,y:0,z:0},true)
    this.capture()
  }
  dispose(){
    this.world.removeVehicleController(this.controller)
    this.world.removeRigidBody(this.body)
    this.scene.remove(this.model)
    this.paint.dispose()
    this.lightGlare.dispose()
    this.brakeLens.dispose()
    this.reverseLens.dispose()
    this.model.traverse(node=>{if(node instanceof T.InstancedMesh)node.dispose()})
    this.steeringWheel.geometry.dispose()
    for(const light of this.lights) light.dispose()
  }
}
