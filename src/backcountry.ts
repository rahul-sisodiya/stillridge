import {CatmullRomCurve3,Vector3} from 'three'

export const juniperBridge={west:-88,east:-30,z:-105,width:5.4,deck:8.42,approach:9}
export const routeJunctions={
  juniper:{x:-31,z:-105},
  ember:{x:-24,z:-160},
  cedar:{x:-112,z:-119},
}
type Segment={x:number,z:number,dx:number,dz:number,lengthSquared:number,width:number}
export function quarryBlend(x:number,z:number){
  const distance=Math.hypot((x-64)/43,(z+36)/61)
  const t=Math.max(0,Math.min(1,(1.12-distance)/.34))
  return t*t*(3-2*t)
}
const routes: {width:number; points:number[][]}[]=[
  {width:4.2,points:[[4,17],[19,16],[28,10],[46,-4],[61,-20],[75,-40],[84,-59],[73,-76],[54,-78],[35,-67],[23,-59]]},
  {width:4.9,points:[[-27,-99],[-34,-105],[-62,-105],[-88,-105],[-112,-119],[-153,-150],[-194,-216],[-229,-296],[-222,-316]]},
  {width:5.1,points:[[-26,-150],[-24,-160],[-6,-170],[23,-184],[49,-213],[73,-213],[92,-195],[114,-180],[123,-173]]},
  {width:4.4,points:[[113,-182],[150,-196],[185,-246],[204,-291],[236,-348],[286,-391],[317,-416],[348,-420],[365,-416]]},
  {width:4.6,points:[[-112,-119],[-157,-82],[-202,-28],[-270,34],[-354,81],[-422,142],[-486,182],[-506,217],[-480,251],[-421,263],[-322,244],[-225,207],[-114,163],[22,123]]},
  {width:4.7,points:[[-225,-306],[-280,-376],[-344,-461],[-393,-567],[-475,-665],[-581,-751],[-675,-852],[-744,-980],[-837,-1082],[-901,-1117]]},
  {width:4.8,points:[[350,-416],[439,-366],[533,-310],[599,-210],[617,-91],[571,13],[492,132],[449,220],[432,270]]},
]
const bucketSize=64
const buckets=new Map<string,Segment[]>()
export const surveyedTracks:Vector3[][]=[]
for(const route of routes){
  const curve=new CatmullRomCurve3(route.points.map(([x,z])=>new Vector3(x,0,z)))
  const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/9))
  surveyedTracks.push(points)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z
    const segment={x:a.x,z:a.z,dx,dz,lengthSquared:dx*dx+dz*dz,width:route.width}
    const margin=route.width+3
    for(let x=Math.floor((Math.min(a.x,b.x)-margin)/bucketSize);x<=Math.floor((Math.max(a.x,b.x)+margin)/bucketSize);x++){
      for(let z=Math.floor((Math.min(a.z,b.z)-margin)/bucketSize);z<=Math.floor((Math.max(a.z,b.z)+margin)/bucketSize);z++){
        const key=x+','+z
        const list=buckets.get(key)
        if(list)list.push(segment)
        else buckets.set(key,[segment])
      }
    }
  }
}
export function spurEdge(x:number,z:number){
  const nearby=buckets.get(Math.floor(x/bucketSize)+','+Math.floor(z/bucketSize))
  if(!nearby)return 10
  let best=10
  for(const s of nearby){
    const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)/s.lengthSquared))
    best=Math.min(best,Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)-s.width)
  }
  return best
}
