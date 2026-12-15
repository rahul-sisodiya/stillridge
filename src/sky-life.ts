import * as T from 'three'

const wingShape=new T.Shape()
wingShape.moveTo(0,0)
wingShape.quadraticCurveTo(.35,.22,.83,.12)
wingShape.quadraticCurveTo(1.36,.23,1.98,.003)
wingShape.quadraticCurveTo(1.32,-.08,.70,-.19)
wingShape.quadraticCurveTo(.24,-.14,0,-.10)
const wingGeometry=new T.ShapeGeometry(wingShape,5)
wingGeometry.rotateX(-Math.PI/2)
const feather=new T.MeshBasicMaterial({color:0x384147,side:T.DoubleSide})
const bodyGeometry=new T.CapsuleGeometry(.08,.31,2,6)
bodyGeometry.rotateX(Math.PI/2)

export class SkyLife{
  private flocks=[this.makeFlock(-35,-122,46,0),this.makeFlock(277,-327,76,2.74)]
  constructor(scene:T.Scene){
    for(const flock of this.flocks)scene.add(flock.group)
  }
  private makeFlock(x:number,z:number,y:number,phase:number){
    const group=new T.Group()
    const birds=Array.from({length:5},()=>{
      const body=new T.Group()
      const right=new T.Mesh(wingGeometry,feather),left=new T.Mesh(wingGeometry,feather)
      left.scale.x=-1
      const core=new T.Mesh(bodyGeometry,feather)
      body.add(left,right,core);group.add(body)
      return {body,left,right}
    })
    return {group,birds,x,z,y,phase}
  }
  update(seconds:number,x:number,z:number,daylight:boolean){
    for(const {group,birds,x:cx,z:cz,y,phase} of this.flocks){
      group.visible=daylight&&Math.hypot(cx-x,cz-z)<610
      if(!group.visible)continue
      const t=seconds*.059+phase
      group.position.set(cx+Math.cos(t)*44,y+Math.sin(t*.81)*5,cz+Math.sin(t)*34)
      group.rotation.y=Math.atan2(Math.sin(t)*44,-Math.cos(t)*34)
      for(let i=0;i<birds.length;i++){
        const {body,left,right}=birds[i]
        const flap=Math.sin(seconds*5.2+i*.9)*.51*Math.pow(.5+.5*Math.sin(t*3.4+i*.7),2)
        left.rotation.z=-flap;right.rotation.z=flap
        body.position.set((i%2===0?1:-1)*i*2.6,Math.sin(t*4.2+i*1.3)*1.15,i*4.4)
        body.scale.setScalar(.54+(i%3)*.073)
      }
    }
  }
}
