import * as T from 'three'
import {height,WATER,type Surface} from './terrain'
const colors:Record<Surface,number>={grass:0xa99a74,dirt:0xc8a67a,sand:0xe2bc86,mud:0x776554,rock:0xb4a798,snow:0xe5eee8,water:0xb4d6cf,wood:0xbca78b}
export class Particles {
  private material=new T.MeshBasicMaterial({transparent:true,opacity:.41,depthWrite:false})
  private mesh=new T.InstancedMesh(new T.PlaneGeometry(2,2),this.material,120)
  private bank=Array.from({length:120},()=>({p:new T.Vector3(),v:new T.Vector3(),age:0,life:0,color:new T.Color(),water:false}))
  private dummy=new T.Object3D()
  private clock=0
  private index=0
  constructor(scene:T.Scene){
    this.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 puffUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npuffUV=uv;')
      shader.fragmentShader='varying vec2 puffUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=puffUV-.5;
        float blob=length(p)+.021*sin(p.x*34.)*cos(p.y*22.);
        diffuseColor.a*=1.-smoothstep(.09,.49,blob);
      `)
    }
    this.mesh.count=0;this.mesh.frustumCulled=false;scene.add(this.mesh)
  }
  emit(position:T.Vector3,surface:Surface,speed:number,dt:number,impact=false){
    if(surface==='wood')return
    if(speed<3 && !impact)return
    this.clock+=dt*(surface==='water'?31:17)
    const count=impact?18:Math.floor(this.clock)
    if(!impact)this.clock-=count
    for(let i=0;i<count;i++){
      const p=this.bank[this.index++%this.bank.length]
      p.p.set(position.x+(Math.random()-.5)*1.6,position.y,position.z+(Math.random()-.5)*1.6)
      p.water=surface==='water'
      p.p.y=p.water?WATER+.03:height(p.p.x,p.p.z)+.18
      p.v.set((Math.random()-.5)*3,(p.water||impact?1.4:0)+Math.random()*1.6,(Math.random()-.5)*3)
      p.age=0;p.life=p.water?.59:.75+Math.random()*.65;p.color.setHex(colors[surface])
    }
  }
  update(dt:number,view:T.Quaternion){
    this.dummy.quaternion.copy(view)
    this.mesh.count=0
    for(const p of this.bank){
      p.age+=dt
      if(p.age>=p.life)continue
      p.p.addScaledVector(p.v,dt);p.v.y-=dt*(p.water?6.4:1.05)
      const t=p.age/p.life
      this.dummy.position.copy(p.p)
      this.dummy.scale.setScalar((p.water?.15:.25+t*.30)*Math.sin(Math.PI*t))
      this.dummy.updateMatrix()
      this.mesh.setColorAt(this.mesh.count,p.color)
      this.mesh.setMatrixAt(this.mesh.count++,this.dummy.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate=true
    if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true
  }
}
