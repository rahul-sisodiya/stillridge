import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {height,random,SEED,trail} from './terrain'
import {paintedSign} from './decals'
import {juniperBridge,routeJunctions,spurEdge} from './backcountry'

const locations=[
  ['Juniper Lookout','Lookout',-48,-94],
  ['Ember Cabin','Cabin',126,-188],
  ['Splitstone Cairn','Beacon',-228,-311],
  ['Glasswater Light','Lighthouse',363,-403],
  ['The Broken Arch','Ruin',-512,230],
  ['Hollow Step','Cave',433,281],
  ['Northwind Crown','Summit',-827,-1104],
  ['Sable Signal','Beacon',1543,807],
  ['Silent Shelf','Lookout',-1992,2076],
  ['Last Snow','Summit',2279,-2295],
] as const
const rand=random(SEED+83)
export const landmarks=locations.map(([name,kind,baseX,baseZ],id)=>{
  let x=baseX+(rand()-.5)*21,z=baseZ+(rand()-.5)*21
  if(kind==='Summit'){
    const originX=x,originZ=z
    for(let dx=-165;dx<=165;dx+=12) for(let dz=-165;dz<=165;dz+=12)
      if(height(originX+dx,originZ+dz)>height(x,z)){x=originX+dx;z=originZ+dz}
  }
  return {id:String(id),name,kind,x,z,y:height(x,z)}
})
const materials=new Map<number,T.MeshLambertMaterial>()
function material(color:number){
  let result=materials.get(color)
  if(!result){result=new T.MeshLambertMaterial({color,flatShading:true});materials.set(color,result)}
  return result
}
const cube=new T.BoxGeometry()
const boulder=new T.DodecahedronGeometry()
const roof=new T.CylinderGeometry(0,1,1,4,1)
const log=new T.CylinderGeometry(1,1,1,8)
const timber=0x76573a
const weathered=0x96795a
const up=new T.Vector3(0,1,0)
function part(parent:T.Group,shape:T.BufferGeometry,color:number,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new T.Mesh(shape,material(color))
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=true;mesh.receiveShadow=true
  parent.add(mesh);return mesh
}
function timberBetween(parent:T.Group,a:T.Vector3,b:T.Vector3,width:number,color=timber){
  const delta=b.clone().sub(a)
  const center=a.clone().lerp(b,.5)
  const beam=part(parent,cube,color,center.x,center.y,center.z,width,delta.length(),width)
  beam.quaternion.setFromUnitVectors(up,delta.normalize())
  return beam
}

export class WorldObjects{
  private objects:T.Group[]
  constructor(private scene:T.Scene,private world:R.World){
    this.objects=landmarks.map(l=>this.build(l))
    this.objects.push(this.trailhead(),this.bridge(),this.slateYard(),this.junction(routeJunctions.juniper,'Juniper Wash','CEDAR TRACK  ←','EMBER CABIN  ↑'),
      this.junction(routeJunctions.ember,'Ember Fork','JUNIPER BASIN  ↓','EMBER CABIN  →'),
      this.junction(routeJunctions.cedar,'Cedar Junction','BROKEN ARCH  ↖','SPLITSTONE  ←'))
    scene.add(...this.objects)
  }
  private slateYard(){
    const o=new T.Group()
    const originX=57,originZ=-27, originY=height(originX,originZ)
    o.position.set(originX,originY,originZ)
    const rand=random(SEED+621)
    const face=new T.CylinderGeometry(.79,1,1,7)
    const stoneColors=[0x777c72,0x97958b,0x696e68,0x89897e,0xaaa598]
    for(let i=0;i<44;i++){
      const x=34+rand()*58,z=-80+rand()*73
      const edge=spurEdge(x,z)
      if(edge<3.1||edge>8.7)continue
      const y=height(x,z), scale=.53+rand()*1.55
      const angle=.33+rand()*.8
      const tilt=(rand()-.5)*.21
      const sx=scale*(1.05+rand()*.62), sz=scale*(.81+rand()*.44)
      for(let bed=0;bed<3;bed++){
        const h=scale*(.22+rand()*.16)
        const slab=part(o,face,stoneColors[(i+bed)%stoneColors.length],
          x-originX+bed*.16,y-originY+bed*scale*.244,z-originZ-bed*.11,sx*(1-bed*.11),h,sz*(1-bed*.10))
        slab.rotation.set(tilt-bed*.013,angle,tilt*.71)
      }
      if(scale>1.3){
        this.world.createCollider(R.ColliderDesc.cuboid(sx*.73,scale*.30,sz*.70)
          .setTranslation(x+.14,y+scale*.17,z-.09)
          .setRotation(new T.Quaternion().setFromAxisAngle(up,angle)))
      }
    }
    const signX=27,signZ=17
    const signY=height(signX,signZ)
    const x=signX-originX,y=signY-originY,z=signZ-originZ
    part(o,cube,0x68513a,x,y+.88,z,.17,1.94,.16)
    part(o,cube,0x4b5144,x,y+1.66,z+.03,2.17,.71,.10)
    const map=paintedSign(384,128,ctx=>{
      ctx.fillStyle='#464b3d';ctx.fillRect(0,0,384,128)
      ctx.strokeStyle='#c3a779';ctx.lineWidth=4;ctx.strokeRect(8,8,368,112)
      ctx.textAlign='center';ctx.fillStyle='#ede2c2';ctx.font='bold 46px Georgia'
      ctx.fillText('Slate Yard',192,64)
      ctx.font='bold 20px sans-serif';ctx.fillText('ROUGH GROUND  ·  LOW RANGE',192,99)
    })
    const panel=new T.Mesh(new T.PlaneGeometry(2.12,.69),new T.MeshLambertMaterial({map}))
    panel.position.set(x,y+1.66,z+.087);o.add(panel)
    return o
  }
  private bridge(){
    const {west,east,z,width,deck,approach}=juniperBridge
    const middle=(west+east)/2
    const o=new T.Group()
    o.position.set(middle,deck,z)
    const spans=[
      {a:west,b:west+approach,ay:height(west,z)+.12,by:deck},
      {a:west+approach,b:east-approach,ay:deck,by:deck},
      {a:east-approach,b:east,ay:deck,by:height(east,z)+.12},
    ]
    const fixed=this.world.createRigidBody(R.RigidBodyDesc.fixed())
    const count=150
    const planks=new T.InstancedMesh(cube,material(0xffffff),count)
    planks.count=0
    const transform=new T.Object3D(), tint=new T.Color()
    const boards=[0x8d765c,0xa08a6f,0xb29b7c,0x7b6851,0x9c8669]
    for(const {a,b,ay,by} of spans){
      const tilt=Math.atan2(by-ay,b-a), run=Math.hypot(b-a,by-ay)
      const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),tilt)
      const collider=R.ColliderDesc.cuboid(run/2,.14,width/2)
        .setTranslation((a+b)/2, (ay+by)/2-.14,z)
        .setRotation(rotation).setFriction(.95)
      this.world.createCollider(collider,fixed)
      const n=Math.ceil(run/.48)
      for(let i=0;i<n;i++){
        const t=(i+.5)/n, index=planks.count
        transform.position.set(T.MathUtils.lerp(a,b,t)-middle,T.MathUtils.lerp(ay,by,t)-deck-.12,0)
        transform.scale.set(run/n-.016,.24,width)
        transform.rotation.set(0,0,tilt)
        transform.updateMatrix()
        planks.setMatrixAt(index,transform.matrix)
        planks.setColorAt(index,tint.setHex(boards[index%boards.length]))
        planks.count++
      }
      for(const side of [-1,1]){
        const rail=side*(width/2-.12)
        for(const h of [.35,.78]){
          timberBetween(o,new T.Vector3(a-middle,ay-deck+h,rail),
            new T.Vector3(b-middle,by-deck+h,rail),h>.5?.17:.10,weathered)
        }
        const railCollider=R.ColliderDesc.cuboid(run/2,.36,.115)
          .setTranslation((a+b)/2,(ay+by)/2+.39,z+rail).setRotation(rotation)
        this.world.createCollider(railCollider,fixed)
      }
    }
    planks.receiveShadow=true
    o.add(planks)
    for(let x=west+2;x<east-1;x+=4.8){
      const span=spans.find(s=>x<=s.b)!
      const top=T.MathUtils.lerp(span.ay,span.by,(x-span.a)/(span.b-span.a))
      for(const side of [-1,1]){
        const sz=side*(width*.5-.14), bottom=height(x,z+sz)-.36
        const cap=top+.91
        part(o,cube,timber,x-middle,(bottom+cap)/2-deck,sz,.29,cap-bottom,.26)
        part(o,cube,weathered,x-middle,cap-deck,sz,.34,.082,.33)
      }
      if(x>west+approach&&x<east-approach){
        const beamY=top-deck-.51, footing=height(x,z)-deck
        timberBetween(o,new T.Vector3(x-middle,footing,-width/2),new T.Vector3(x-middle,beamY,width/2),.19)
        timberBetween(o,new T.Vector3(x-middle,footing,width/2),new T.Vector3(x-middle,beamY,-width/2),.19)
      }
    }
    return o
  }
  private junction(point:{x:number,z:number},name:string,first:string,second:string){
    const x=point.x+5.8,z=point.z+6.8
    const o=new T.Group();o.position.set(x,height(x,z),z)
    part(o,cube,timber,0,1.06,0,.17,2.37,.17)
    const map=paintedSign(384,224,ctx=>{
      ctx.fillStyle='#30493c';ctx.fillRect(0,0,384,224)
      ctx.strokeStyle='#c9b589';ctx.lineWidth=4;ctx.strokeRect(8,8,368,208)
      ctx.fillStyle='#eee2bc';ctx.textAlign='center'
      ctx.font='bold 39px Georgia';ctx.fillText(name,192,68)
      ctx.font='bold 23px sans-serif';ctx.fillText(first,192,130);ctx.fillText(second,192,178)
    })
    part(o,cube,timber,0,1.66,.04,2.02,1.19,.11)
    const display=new T.Mesh(new T.PlaneGeometry(1.97,1.15),new T.MeshLambertMaterial({map}))
    display.position.set(0,1.66,.102);o.add(display)
    for(let i=0;i<3;i++){
      const dx=.74+i*.59,dz=.35+i*.43
      part(o,boulder,0x8a8272,dx,height(x+dx,z+dz)-o.position.y+.14,dz,.72,.42,.59)
    }
    return o
  }
  private trailhead(){
    const group=new T.Group()
    const z=-23,x=trail(z)+8.7,y=height(x,z)
    group.position.set(x,y,z)
    const timber=0x76573a
    for(const side of [-1,1]){
      part(group,cube,timber,side*1.09,1.19,0,.17,2.53,.19)
      part(group,cube,0x58432d,side*1.09,2.46,0,.22,.11,.23)
    }
    part(group,cube,0x354c3e,0,1.85,.07,2.34,.87,.13)
    const map=paintedSign(512,192,ctx=>{
      ctx.fillStyle='#354c3e';ctx.fillRect(0,0,512,192)
      ctx.strokeStyle='#d0b481';ctx.lineWidth=5;ctx.strokeRect(10,10,492,172)
      ctx.fillStyle='#e9dbb5';ctx.textAlign='center';ctx.font='bold 22px sans-serif'
      ctx.fillText('STILLRIDGE BACKCOUNTRY',256,54)
      ctx.font='bold 46px Georgia';ctx.fillText('Juniper Basin',256,109)
      ctx.font='bold 18px sans-serif';ctx.fillText('LOOKOUT TRAIL   ↑',256,153)
    })
    const sign=new T.Mesh(new T.PlaneGeometry(2.30,.83),new T.MeshLambertMaterial({map}))
    sign.position.set(0,1.85,.145);group.add(sign)
    for(let i=0;i<6;i++){
      const pz=z-i*3.45,px=trail(pz)+8.1
      const a=new T.Vector3(px-x,height(px,pz)-y,pz-z)
      part(group,cube,timber,a.x,a.y+.44,a.z,.18,1.09,.18).rotation.z=Math.sin(i*2)*.06
      if(i===5)continue
      const qz=pz-3.45,qx=trail(qz)+8.1
      const b=new T.Vector3(qx-x,height(qx,qz)-y,qz-z), midpoint=a.clone().lerp(b,.5)
      for(const rail of [.38,.74]){
        const beam=part(group,cube,i%2?0x97765b:0x87664b,midpoint.x,midpoint.y+rail,midpoint.z,.075,.115,a.distanceTo(b)+.1)
        beam.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),b.clone().sub(a).normalize())
      }
    }
    for(let i=0;i<5;i++){
      const rz=z+3.2-i*.58, rx=trail(rz)+7.0 + Math.sin(i*5)*.57
      part(group,boulder,0x8a8579,rx-x,height(rx,rz)-y+.14,rz-z,.43+i*.045,.31,.61).rotation.y=i*1.37
    }
    return group
  }
  update(x:number,z:number){this.objects.forEach(o=>o.visible=Math.hypot(x-o.position.x,z-o.position.z)<1000)}
  camp(x:number,z:number){
    const group=new T.Group();group.position.set(x,height(x,z),z)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      part(group,boulder,0x797166,Math.cos(a)*.55,.12,Math.sin(a)*.55,.44,.38,.41)
    }
    for(const angle of [-.6,.7])part(group,cube,0x574331,0,.15,0,.29,.21,1).rotation.y=angle
    const flame=new T.Mesh(new T.IcosahedronGeometry(.39,0),new T.MeshBasicMaterial({color:0xff9241}))
    flame.position.y=.43;flame.scale.y=1.55
    const light=new T.PointLight(0xff922c,21,13,1.6);light.position.y=.65
    group.add(light,flame);this.scene.add(group)
    return {group,flame,light}
  }
  private build(l:typeof landmarks[number]){
    const o=new T.Group();o.position.set(l.x,l.y,l.z)
    if(l.kind==='Cabin'){
      part(o,cube,0x80674d,0,1.4,0,5,3.6,4)
      this.world.createCollider(R.ColliderDesc.cuboid(2.48,1.81,1.98).setTranslation(l.x,l.y+1.4,l.z))
      part(o,roof,0x4d503f,0,3.85,0,4.04,1.92,3.23).rotation.y=Math.PI/4
      part(o,cube,0x433328,.72,1.09,2.04,1,2.12,.13)
      const window=part(o,cube,0x6e837c,-1.25,1.93,2.05,1.1,.95,.11)
      window.material=new T.MeshLambertMaterial({color:0xb29465, emissive:0x76552c,emissiveIntensity:.62})
      for(const x of [-1.78,-1.25,-.72])part(o,cube,0xd2ba92,x,1.93,2.119,.076,1.01,.048)
      for(const y of [1.46,1.93,2.4])part(o,cube,0xd2ba92,-1.25,y,2.119,1.12,.06,.049)
      for(let i=0;i<8;i++){
        const y=.33+i*.36
        part(o,cube,0x67513f,-2.515,y,0,.027,.031,3.95)
        part(o,cube,0x67513f,2.515,y,0,.027,.031,3.95)
      }
      part(o,cube,weathered,0,.13,2.68,5.1,.32,1.32)
      for(const x of [-2.32,2.32])part(o,cube,timber,x,1.63,3.16,.15,3.04,.15)
      part(o,cube,0x515345,0,3.04,2.61,5.34,.16,1.79).rotation.x=.14
      part(o,cube,timber,-2.15,.76,2.78,1.14,.11,.38)
      for(let i=0;i<9;i++){
        const x=2.7+(i%3)*.27,y=.2+Math.floor(i/3)*.24
        part(o,log,i%3===0?0xb2966c:0x79614b,x,y,1.15,.17,.67,.17).rotation.x=Math.PI*.5
      }
      for(const x of [-2.33,2.33])part(o,cube,timber,x,.41,3.11,.22,.73,.24)
      part(o,cube,0x74685a,1.42,4.22,-.6,.57,1.74,.55)
    } else if(l.kind==='Lighthouse'){
      const column=new T.CylinderGeometry(1,1.5,1,9)
      this.world.createCollider(R.ColliderDesc.cylinder(6.4,2.1).setTranslation(l.x,l.y+5,l.z))
      part(o,column,0xd6c9b2,0,5,0,1.65,13,1.65)
      part(o,column,0x9d4f3b,0,7.4,0,1.83,2.3,1.83)
      const lens=part(o,column,0xced9b1,0,11.9,0,1.27,2,1.27)
      lens.material=new T.MeshLambertMaterial({color:0xe2cb90,emissive:0xd59e4e,emissiveIntensity:.55})
      const balcony=new T.CylinderGeometry(2.2,2.05,.28,12)
      part(o,balcony,0x786e58,0,11.17,0,1,1,1)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,b=a+Math.PI/6
        part(o,cube,0x51564b,Math.cos(a)*2.02,11.62,Math.sin(a)*2.02,.075,.91,.075)
        timberBetween(o,new T.Vector3(Math.cos(a)*2.02,12.05,Math.sin(a)*2.02),
          new T.Vector3(Math.cos(b)*2.02,12.05,Math.sin(b)*2.02),.062,0x51564b)
      }
      part(o,cube,0x4f5955,0,.98,2.08,.83,2.22,.12)
      part(o,roof,0x663f35,0,13.5,0,2.5,1.52,2.5)
    } else if(l.kind==='Lookout'){
      for(const i of [-1,1])for(const j of [-1,1]){
        const x=i*1.37,z=j*1.37,bottom=height(l.x+x,l.z+z)-l.y-.18
        const cap=j===1&&i===1?2.69:3.48
        part(o,cube,0x65513b,x,(cap+bottom)/2,z,.24,cap-bottom,.24)
        this.world.createCollider(R.ColliderDesc.cuboid(.125,(cap-bottom)*.5,.125)
          .setTranslation(l.x+x,l.y+(cap+bottom)*.5,l.z+z))
      }
      part(o,cube,0x9d8463,0,2.57,0,3.14,.25,3.14)
      for(const i of [-1,1]){
        for(const h of [3.05,3.44])part(o,cube,0xb09b79,i*1.41,h,0,.115,.13,2.95)
        for(const h of [3.05,3.44])part(o,cube,0xb09b79,0,h,-1.41,2.95,.13,.115)
        timberBetween(o,new T.Vector3(i*1.35,.34,-1.35),new T.Vector3(i*1.35,2.5,1.35),.13)
      }
      const stairFoot=height(l.x,l.z+4.4)-l.y
      for(let i=0;i<11;i++){
        const f=i/10
        part(o,cube,i%2?weathered:0x866749,0,T.MathUtils.lerp(2.49,stairFoot+.06,f),
          T.MathUtils.lerp(1.43,4.48,f),.98,.13,.37)
      }
      for(const side of [-1,1]){
        const x=side*.51
        timberBetween(o,new T.Vector3(x,2.49,1.40),new T.Vector3(x,stairFoot,4.5),.15)
        timberBetween(o,new T.Vector3(x,3.25,1.40),new T.Vector3(x,stairFoot+.79,4.5),.085,weathered)
      }
      part(o,cube,0x97775c,-.78,2.98,-1.09,1.11,.13,.31)
    } else if(l.kind==='Cave'||l.kind==='Ruin'){
      for(let i=0;i<7;i++){
        const angle=i*Math.PI/6
        part(o,boulder,0x746f63,Math.cos(angle)*3,Math.sin(angle)*3,0,2.4,2.7,2.3).rotation.z=angle
      }
      if(l.kind==='Cave')part(o,cube,0x252820,0,1.27,-.64,4.6,3.2,.15)
    } else {
      for(let i=0;i<4;i++)part(o,boulder,0x9a8c72,0,i*.39,0,1.8-i*.31,.73,1.6-i*.26).rotation.y=i
      part(o,cube,0xac6843,0,2.22,0,.09,1.63,.1)
      part(o,cube,0xd7ac57,.27,2.87,0,.57,.37,.06)
    }
    return o
  }
}
