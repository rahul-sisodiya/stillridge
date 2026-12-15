import * as T from 'three'
import {drivingHeight} from './terrain'
import {activeTrial,type TrialProgress} from './trials'

const wood=new T.MeshLambertMaterial({color:0x594632})
const gold=new T.MeshLambertMaterial({color:0xffc47d,emissive:0x9b4b13,emissiveIntensity:.28,side:T.DoubleSide})
const geometry=new T.BoxGeometry()
const pennant=new T.Shape()
pennant.moveTo(0,0);pennant.lineTo(.72,-.15);pennant.lineTo(0,-.36);pennant.closePath()
const flag=new T.ShapeGeometry(pennant)

export class TrialMarkers{
  private group=new T.Group()
  private key=''
  constructor(scene:T.Scene){
    this.group.visible=false
    scene.add(this.group)
  }
  update(progress:TrialProgress|null,visible:boolean,seconds:number){
    const active=activeTrial(progress)
    this.group.visible=active!==null&&visible
    if(!active)return
    const key=active.trial.id+active.next
    if(key!==this.key){
      this.key=key
      this.group.clear()
      const [x,z]=active.gate
      const before=active.trial.gates[Math.max(0,active.next-1)]
      const after=active.trial.gates[Math.min(active.next+1,active.trial.gates.length-1)]
      const angle=Math.atan2(after[1]-before[1],after[0]-before[0])
      const offset=active.trial.id==='juniper'&&active.next>=4&&active.next<=5?2.25:3.35
      for(const side of [-1,1]){
        const px=x-Math.sin(angle)*offset*side,pz=z+Math.cos(angle)*offset*side
        const p=new T.Group()
        p.position.set(px,drivingHeight(px,pz),pz)
        const pole=new T.Mesh(geometry,wood)
        pole.scale.set(.145,2.58,.145);pole.position.y=1.19;pole.castShadow=true
        const cap=new T.Mesh(geometry,gold)
        cap.scale.set(.215,.25,.215);cap.position.y=2.34
        const cloth=new T.Mesh(flag,gold)
        cloth.position.y=2.34;cloth.rotation.y=-angle-Math.PI*.25*side
        p.add(pole,cap,cloth);this.group.add(p)
      }
    }
    gold.emissiveIntensity=.29+.12*Math.sin(seconds*3.2)
  }
}
