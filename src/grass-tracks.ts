import * as T from 'three'

const size=128
const cellsPerMeter=2
const mask=size-1
export class GrassTracks{
  private pixels=new Uint8Array(size*size)
  readonly texture=new T.DataTexture(this.pixels,size,size,T.RedFormat)
  private lastX=Infinity
  private lastZ=Infinity
  private elapsed=0
  private decay=0
  constructor(){
    this.texture.wrapS=this.texture.wrapT=T.RepeatWrapping
    this.texture.magFilter=this.texture.minFilter=T.LinearFilter
    this.texture.needsUpdate=true
  }
  update(x:number,z:number,yaw:number,dt:number,active:boolean,recovery:number){
    const jumped=Math.hypot(x-this.lastX,z-this.lastZ)>12
    if(jumped){this.pixels.fill(0);this.texture.needsUpdate=true}
    this.elapsed+=dt
    if(!jumped&&this.elapsed<.05)return
    if(!jumped){
      const previousX=Math.floor(this.lastX*cellsPerMeter),previousZ=Math.floor(this.lastZ*cellsPerMeter)
      const currentX=Math.floor(x*cellsPerMeter),currentZ=Math.floor(z*cellsPerMeter)
      for(let i=Math.min(previousX,currentX);i<Math.max(previousX,currentX);i++){
        const column=(i+size/2)&mask
        for(let j=0;j<size;j++)this.pixels[j*size+column]=0
      }
      for(let i=Math.min(previousZ,currentZ);i<Math.max(previousZ,currentZ);i++){
        const row=((i+size/2)&mask)*size
        this.pixels.fill(0,row,row+size)
      }
    }
    const elapsed=this.elapsed
    this.elapsed=0
    this.decay+=elapsed*255/Math.max(.5,recovery)
    const loss=Math.floor(this.decay)
    this.decay-=loss
    for(let i=0;i<this.pixels.length;i++)if(this.pixels[i])this.pixels[i]=Math.max(0,this.pixels[i]-loss)
    if(active){
      const distance=jumped?0:Math.hypot(x-this.lastX,z-this.lastZ)
      const steps=Math.max(1,Math.ceil(distance/.36))
      const sin=Math.sin(yaw),cos=Math.cos(yaw)
      for(let step=1;step<=steps;step++){
        const t=step/steps
        const px=jumped?x:T.MathUtils.lerp(this.lastX,x,t)
        const pz=jumped?z:T.MathUtils.lerp(this.lastZ,z,t)
        for(let j=Math.floor((pz-2.35)*cellsPerMeter);j<=Math.ceil((pz+2.35)*cellsPerMeter);j++){
          for(let i=Math.floor((px-2.35)*cellsPerMeter);i<=Math.ceil((px+2.35)*cellsPerMeter);i++){
            const dx=(i+.5)/cellsPerMeter-px,dz=(j+.5)/cellsPerMeter-pz
            const across=Math.abs(dx*cos-dz*sin),along=Math.abs(dx*sin+dz*cos)
            const body=(1-T.MathUtils.smoothstep(across,.52,1.34))*.58
            const tire=1-T.MathUtils.smoothstep(Math.abs(across-.8),.12,.39)
            const pressure=Math.max(body,tire)*(1-T.MathUtils.smoothstep(along,1.23,2.16))
            const index=(j&mask)*size+(i&mask)
            this.pixels[index]=Math.max(this.pixels[index],Math.round(pressure*255))
          }
        }
      }
    }
    this.lastX=x;this.lastZ=z
    this.texture.needsUpdate=true
  }
}
