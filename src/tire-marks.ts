import * as T from 'three'
import {drivingSurfaceAt,type Surface} from './terrain'
import type {Vehicle} from './vehicle'

const capacity=450
const colors:Partial<Record<Surface,number>>={dirt:0x4b331f,sand:0x796042,mud:0x302318,snow:0x647687,grass:0x465233}

export class TireMarks{
  private positions=new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage)
  private tones=new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage)
  private times=new T.BufferAttribute(new Float32Array(capacity*4),1).setUsage(T.DynamicDrawUsage)
  private clock={value:0}
  private geometry=new T.BufferGeometry()
  private last=[new T.Vector3(),new T.Vector3()]
  private valid=[false,false]
  private next=0
  private visible=0
  private point=new T.Vector3()
  private normal=new T.Vector3()
  private sideways=new T.Vector3()
  private motion=new T.Vector3()
  private tint=new T.Color()
  constructor(scene:T.Scene){
    const edge=new Float32Array(capacity*4)
    const indices=[]
    for(let i=0;i<capacity;i++){
      const a=i*4
      edge[a]=-1;edge[a+1]=1;edge[a+2]=-1;edge[a+3]=1
      indices.push(a,a+1,a+2,a+1,a+3,a+2)
    }
    this.geometry.setIndex(indices)
    this.geometry.setAttribute('position',this.positions)
    this.geometry.setAttribute('tone',this.tones)
    this.geometry.setAttribute('born',this.times)
    this.geometry.setAttribute('edge',new T.BufferAttribute(edge,1))
    this.geometry.setDrawRange(0,0)
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1,
      uniforms:{clock:this.clock},
      vertexShader:`attribute vec3 tone; attribute float born, edge;
        varying vec3 tint; varying float stamp, across;
        void main(){tint=tone; stamp=born; across=edge;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float clock; varying vec3 tint; varying float stamp, across;
        void main(){float alpha=(1.-smoothstep(.43,1.,abs(across))) *
          (1.-smoothstep(16.,37.,clock-stamp))*.48;
          gl_FragColor=vec4(tint,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh=new T.Mesh(this.geometry,material)
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  reset(){this.valid.fill(false)}
  update(car:Vehicle,seconds:number,driving:boolean){
    this.clock.value=seconds
    if(!driving||car.speed<3){this.reset();return}
    let changed=false
    for(let i=0;i<2;i++){
      const wheel=1+i*2
      const contact=car.controller.wheelIsInContact(wheel)?car.controller.wheelContactPoint(wheel):null
      const color=contact?colors[drivingSurfaceAt(contact.x,contact.y,contact.z)]:undefined
      if(!contact||color===undefined){this.valid[i]=false;continue}
      const hitNormal=car.controller.wheelContactNormal(wheel)
      this.normal.set(hitNormal?.x??0,hitNormal?.y??1,hitNormal?.z??0)
      this.point.set(contact.x,contact.y,contact.z).addScaledVector(this.normal,.018)
      this.motion.subVectors(this.point,this.last[i])
      const length=this.motion.length()
      if(!this.valid[i]||length>2.2){
        this.last[i].copy(this.point);this.valid[i]=true;continue
      }
      if(length<.255)continue
      this.sideways.crossVectors(this.motion,this.normal).normalize().multiplyScalar(.125)
      const index=this.next*4
      this.tint.setHex(color)
      for(let j=0;j<4;j++){
        const point=j<2?this.last[i]:this.point
        const sign=j%2===0?-1:1
        this.positions.setXYZ(index+j,point.x+sign*this.sideways.x,point.y+sign*this.sideways.y,point.z+sign*this.sideways.z)
        this.tones.setXYZ(index+j,this.tint.r,this.tint.g,this.tint.b)
        this.times.setX(index+j,seconds)
      }
      this.last[i].copy(this.point)
      this.next=(this.next+1)%capacity
      this.visible=Math.min(capacity,this.visible+1)
      changed=true
    }
    if(changed){
      this.positions.needsUpdate=this.tones.needsUpdate=this.times.needsUpdate=true
      this.geometry.setDrawRange(0,this.visible*6)
    }
  }
}
