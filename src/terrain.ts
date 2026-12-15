import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {createNoise2D} from './noise'
import {juniperBridge,quarryBlend,spurEdge} from './backcountry'
import {ground,water,meadowGrass,coniferFoliage,treeFoliage,leafSprigs,fadeCameraFoliage} from './landscape-materials'

export const SIZE = 128
export const LIMIT = 4096
export const SEED = 48127
export function random(seed: number) {
  return () => {
    seed += 0x6D2B79F5
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
const noise = createNoise2D(random(SEED))
function placementHeight(x:number,z:number){
  return T.MathUtils.clamp(.5+noise(x*.73,z*.81)*.65,0,1)
}
export const surfaces = {
  grass: {color: 0x82924e, grip: 1.91, roll: .91},
  dirt: {color: 0xb69a72, grip: 1.93, roll: .76},
  sand: {color: 0xc6a271, grip: 1.48, roll: 1.72},
  mud: {color: 0x695847, grip: 1.12, roll: 3.65},
  rock: {color: 0x827d77, grip: 2.35, roll: .85},
  snow: {color: 0xd4dbd7, grip: 1.08, roll: 1.62},
  water: {color: 0x536e64, grip: 1.35, roll: 4.5},
  wood: {color: 0x9a8268, grip: 1.92, roll: .41},
}
export type Surface = keyof typeof surfaces
export function trail(z: number) { return 26 * Math.sin(z / 105) + 14 * Math.sin(z / 49) }
function trailheadMeadow(x:number,z:number){
  return 1-T.MathUtils.smoothstep(Math.hypot((x-trail(z))*.95,(z+55)*.37),34,112)
}
export function height(x: number, z: number) {
  const wx = x + 130 * noise(x/480,z/480)
  const wz = z + 130 * noise(z/560,x/560)
  const broad = noise(wx/920,wz/920)
  const folded = noise(wx/520,wz/520)
  const ridge = (1-Math.sqrt(folded*folded+.006)) ** 3
  const mountain = Math.max(0,broad+.27) * ridge * 255
  const local = 15 * noise(x/170,z/170) + 4 * noise(x/49,z/49) + 1.1 * noise(x/13,z/13)
  const valley = Math.min(1, Math.abs(x-trail(z))/130)
  const opening = Math.min(1,Math.hypot(x,z)/530)
  const shoreBend=noise(x/77+4,z/95-3)
  const lakeDistance=Math.hypot((x-290+shoreBend*15)/136,(z+310+shoreBend*22)/210)
  const basin=(1-T.MathUtils.smoothstep(lakeDistance,.18,1.08))*23
  const river = Math.exp(-(((x-308-52*Math.sin(z/274))/19)**2))
  const highland=T.MathUtils.smoothstep(mountain,26,75)*opening
  const gulch=1-T.MathUtils.smoothstep(Math.abs(noise(wx/136+5,wz/196-9)),.06,.31)
  const ridgeRelief=highland*(8*noise(wx/89,wz/128)-9*gulch)
  const landscape = 12 + local*(.44+.56*valley) + mountain*(.08+.92*opening) + 26*broad*opening + ridgeRelief - basin - river*20
  // Keep a broad meadow floor along the opening drive so the lookout and
  // the slopes behind it stay visible from the trail.
  const bridgeDistance=Math.hypot(x-T.MathUtils.clamp(x,juniperBridge.west,juniperBridge.east),z-juniperBridge.z)
  const quarry=quarryBlend(x,z)
  const meadow=trailheadMeadow(x,z)*T.MathUtils.smoothstep(bridgeDistance,12,33)*(1-quarry)
  const lookoutRise=Math.exp(-(((x+60)/23)**2+((z+98)/32)**2))*12
  const meadowFloor=16+z*.023+3.8*Math.sin((x-trail(z))/46)+local*.19+lookoutRise
  const openingValley=T.MathUtils.lerp(landscape,meadowFloor,meadow*.94)
  const trailhead = T.MathUtils.smoothstep(Math.hypot(x*1.28,(z-8)*.69),10,59)
  const graded = T.MathUtils.lerp(16 + z*.019,openingValley,trailhead)
    + quarry*(Math.sin(x*.27+z*.32)*.48+Math.sin(z*.62-x*.11)*.26)
  return graded >= WATER ? graded : WATER - 1.2 * (1 - Math.exp((graded - WATER) / 4.5))
}
export const WATER = 6.4
export function surfaceAt(x:number,z:number): Exclude<Surface,'wood'> {
  const h = height(x,z)
  if(h < WATER) return 'water'
  if(h < WATER+1.2) return 'mud'
  if(quarryBlend(x,z)>.34 && noise(x*.10,z*.13)>.22)return 'rock'
  if(Math.abs(x-trail(z)) < 5.2 + noise(x/28,z/28)*2 || spurEdge(x,z)<0) return 'dirt'
  if(h > 111) return 'snow'
  if(h > 62 || Math.abs(height(x+2,z)-h)+Math.abs(height(x,z+2)-h)>3.8) return 'rock'
  if(noise(x/1100+1,z/1100-3) > .42) return 'sand'
  return 'grass'
}
export function bridgeHeight(x:number,z:number){
  const {west,east,z:axis,width,deck,approach}=juniperBridge
  if(x<west||x>east||Math.abs(z-axis)>width*.5)return null
  if(x<west+approach)return T.MathUtils.lerp(height(west,axis)+.12,deck,(x-west)/approach)
  if(x>east-approach)return T.MathUtils.lerp(height(east,axis)+.12,deck,(east-x)/approach)
  return deck
}
export function drivingHeight(x:number,z:number){
  return Math.max(height(x,z),bridgeHeight(x,z)??-Infinity)
}
export function drivingSurfaceAt(x:number,y:number,z:number):Surface{
  const deck=bridgeHeight(x,z)
  return deck!==null&&y>=deck-.36?'wood':surfaceAt(x,z)
}
type Chunk = {group:T.Group, lod:number, edges:string, body?:R.RigidBody}
const lodForDistance=(d:number)=>d<=1?0:d<=3?1:d<=7?2:3
const resolution=[32,16,8,8]
const edgeOffsets=[[-1,0],[1,0],[0,-1],[0,1]]
const trunk = new T.CylinderGeometry(.12,.29,1,8)
const bough = new T.CylinderGeometry(.037,.114,1,6)
const crown = new T.SphereGeometry(1,9,7)
const crownPosition=crown.attributes.position
for(let i=0;i<crownPosition.count;i++){
  const x=crownPosition.getX(i),y=crownPosition.getY(i),z=crownPosition.getZ(i)
  const radius=1+.13*Math.sin(x*10+y*8)*Math.cos(z*7-y*2)+.08*Math.cos(z*13+x*5)
  crownPosition.setXYZ(i,x*radius,y*radius,z*radius)
}
crown.computeVertexNormals()
const stone = new T.IcosahedronGeometry(1,1)
const stoneVertices=stone.attributes.position
for(let i=0;i<stoneVertices.count;i++){
  const x=stoneVertices.getX(i),y=stoneVertices.getY(i),z=stoneVertices.getZ(i)
  const weathered=1+.11*Math.sin(x*7+z*4)+.13*Math.cos(y*5-x*4)
  stoneVertices.setXYZ(i,x*weathered,y*weathered,z*weathered)
}
stone.computeVertexNormals()
const bark = new T.MeshLambertMaterial({color:0xffffff})
fadeCameraFoliage(bark)
const evergreen=[0x3c674c,0x45775a,0x628566]
const broadleafGreen=[0x567e37,0x658a3d,0x80974b]
const aspen=[0x9f7531,0xc49a49,0xd4b45d]
const meadowTints=[0xb8832f,0xe0a23c,0xf2c265,0xc79747,0xd9822b,0xc3a059]
const meadowGreen=new T.Color(0x86974f)
const conifer=new T.BufferGeometry()
const needles:number[]=[]
const needleColors:number[]=[]
for(let tier=0;tier<7;tier++){
  const y=.21+tier*.101,r=.23*(1-tier*.125),count=16
  const tip=[.018*Math.sin(tier*.8),y+.16,.013*Math.cos(tier)]
  for(let i=0;i<count;i++){
    const point=(k:number)=>{
      const a=k/count*Math.PI*2+tier*.61
      const span=r*(k%2===0?1:.70)*(1+Math.sin(k*3.6+tier)*.17)
      return [Math.cos(a)*span,y+(k%2===0?-.035:.021)+.017*Math.sin(a*3+tier),Math.sin(a)*span]
    }
    needles.push(...tip,...point(i+1),...point(i))
    const light=.69+tier*.04
    needleColors.push(.91,.94,.88,light,light,light,light,light,light)
  }
}
conifer.setAttribute('position',new T.Float32BufferAttribute(needles,3))
conifer.setAttribute('color',new T.Float32BufferAttribute(needleColors,3))
conifer.computeVertexNormals()
const branchAxis=new T.Vector3(0,1,0)
const sprayGeometry=new T.PlaneGeometry(2.85,2.6)
const rock = new T.MeshLambertMaterial({color:0x827a70})
const tuft = new T.BufferGeometry()
const bladeVertices:number[]=[], bladeIndices:number[]=[], bladeColors:number[]=[]
for(let i=0;i<6;i++){
  const a=i*2.39996,x=Math.cos(a),z=Math.sin(a)
  const height=.39+(i%5)*.154
  const bend=.16+(i%4)*.12
  const spread=.13+(i%3)*.12
  const root=bladeVertices.length/3
  for(let j=0;j<4;j++){
    const t=j/4
    const r=spread+bend*t*t
    const lateral=Math.sin(t*2.4+i)*t*.065
    const width=(.013+(i%3)*.006)*(1-t*.81)
    const y=height*(t+.19*Math.sin(t*Math.PI))
    const v=.43+t*.56
    bladeVertices.push(x*r-z*(width+lateral),y,z*r+x*(width+lateral),
      x*r+z*(width-lateral),y,z*r-x*(width-lateral))
    bladeColors.push(v*.88,v*.94,v*.76,v,v,v*.92)
    if(j>0){
      const p=root+j*2
      bladeIndices.push(p-2,p-1,p,p,p-1,p+1)
    }
  }
  const tip=root+8
  bladeVertices.push(x*(spread+bend)-z*.033,height,z*(spread+bend)+x*.033)
  bladeColors.push(1,.98,.87)
  bladeIndices.push(tip-2,tip-1,tip)
}
tuft.setAttribute('position',new T.Float32BufferAttribute(bladeVertices,3))
tuft.setAttribute('color',new T.Float32BufferAttribute(bladeColors,3))
tuft.setIndex(bladeIndices)
tuft.computeVertexNormals()
const bloom = new T.IcosahedronGeometry(.14,0)
const white = new T.MeshLambertMaterial({color:0xffffff})
const scree = new T.IcosahedronGeometry(1,0)
export class Terrain {
  chunks = new Map<string,Chunk>()
  private center = ''
  private meadowPatches=new Set<T.InstancedMesh>()
  meadow={reach:58}
  private pending: {a:number,b:number,d:number,lod:number,edges:number[]}[]=[]
  constructor(private scene:T.Scene,private world:R.World,private radius=6) {}
  setViewRadius(radius:number){
    if(this.radius===radius)return
    this.radius=radius;this.center=''
  }
  update(x:number,z:number, immediate=false) {
    const cx = Math.floor(x/SIZE), cz = Math.floor(z/SIZE)
    const center = cx+','+cz
    if(center!==this.center){
      this.pending=[]
      for(let dz=-this.radius;dz<=this.radius;dz++) for(let dx=-this.radius;dx<=this.radius;dx++){
        const a=cx+dx,b=cz+dz
        if(a < -32 || a >= 32 || b < -32 || b >= 32) continue
        const d=Math.max(Math.abs(dx),Math.abs(dz))
        const lod=lodForDistance(d)
        const edges=edgeOffsets.map(([ox,oz])=>Math.max(lod,lodForDistance(Math.max(Math.abs(dx+ox),Math.abs(dz+oz)))))
        const existing=this.chunks.get(a+','+b)
        if(existing?.lod===lod && existing.edges===edges.join())continue
        this.pending.push({a,b,d,lod,edges})
      }
      this.pending.sort((a,b)=>a.d-b.d)
      for(const [key,chunk] of this.chunks){
        const [a,b]=key.split(',').map(Number)
        if(Math.max(Math.abs(a-cx),Math.abs(b-cz))>this.radius) this.remove(key,chunk)
      }
      this.center=center
    }
    const count=immediate?9:3
    for(const {a,b,lod,edges} of this.pending.splice(0,count)){
      const key=a+','+b, existing=this.chunks.get(key)
      if(existing) this.remove(key,existing)
      this.chunks.set(key,this.build(a,b,lod,edges))
    }
    for(const patch of this.meadowPatches){
      const {worldX,worldZ}=patch.userData
      patch.visible=Math.hypot(worldX-x,worldZ-z)<=this.meadow.reach+27
    }
  }
  private remove(key:string,chunk:Chunk){
    if(chunk.body) this.world.removeRigidBody(chunk.body)
    this.scene.remove(chunk.group)
    for(const o of chunk.group.children) {
      if(o instanceof T.InstancedMesh){this.meadowPatches.delete(o);o.dispose()}
      else if(o instanceof T.Mesh) o.geometry.dispose()
    }
    this.chunks.delete(key)
  }
  private build(cx:number,cz:number,lod:number,edges:number[]):Chunk{
    const n=resolution[lod], step=SIZE/n
    const ox=cx*SIZE, oz=cz*SIZE
    const group=new T.Group()
    group.position.set(ox,0,oz)
    this.scene.add(group)
    const data=new Float32Array((n+1)**2)
    for(let i=0;i<=n;i++) for(let j=0;j<=n;j++) data[i*(n+1)+j]=height(ox+i*step,oz+j*step)
    // Match the neighboring mesh's edge samples before constructing triangles or colliders.
    for(let edge=0;edge<4;edge++){
      const stride=n/resolution[edges[edge]]
      if(stride===1)continue
      const index=(k:number)=>edge===0?k:edge===1?n*(n+1)+k:edge===2?k*(n+1):k*(n+1)+n
      for(let k=1;k<n;k++){
        const lower=Math.floor(k/stride)*stride
        const fraction=(k-lower)/stride
        data[index(k)]=T.MathUtils.lerp(data[index(lower)],data[index(lower+stride)],fraction)
      }
    }
    const groundHeight=(x:number,z:number)=>{
      const gx=x/step,gz=z/step
      const i=Math.min(n-1,Math.floor(gx)),j=Math.min(n-1,Math.floor(gz))
      const u=gx-i,v=gz-j
      const a=i*(n+1)+j,b=a+1,d=a+n+1,e=d+1
      return u+v<=1 ? data[a]*(1-u-v)+data[d]*u+data[b]*v
        : data[e]*(u+v-1)+data[b]*(1-u)+data[d]*(1-v)
    }
    const swatches = {
      grass:new T.Color(surfaces.grass.color), sand:new T.Color(surfaces.sand.color),
      stone:new T.Color(surfaces.rock.color), snow:new T.Color(surfaces.snow.color),
      shore:new T.Color(surfaces.mud.color), lakebed:new T.Color(surfaces.water.color),
    }
    const pos:number[]=[], normals:number[]=[], colors:number[]=[], biomes:number[]=[], road:number[]=[]
    const triangles:number[]=[], wet:number[]=[], depths:number[]=[]
    const normal=new T.Vector3()
    const sample=3.2
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
      const x=ox+i*step,z=oz+j*step,h=height(x,z)
      const dx=height(x+sample,z)-height(x-sample,z)
      const dz=height(x,z+sample)-height(x,z-sample)
      normal.set(-dx,2*sample,-dz).normalize()
      const grade=(Math.abs(dx)+Math.abs(dz))/sample
      const biome=noise(x/1100+1,z/1100-3)
      const sand=T.MathUtils.smoothstep(biome,.33,.52)
      const lee=noise(x*.018+7,z*.027-6)
      const coat=T.MathUtils.smoothstep(h+lee*16+noise(x*.043,z*.043)*4,100,120)
      const quarry=quarryBlend(x,z)
      const cliffs=Math.max(T.MathUtils.smoothstep(h,55,72),T.MathUtils.smoothstep(grade,2.4,5.4),
        quarry*T.MathUtils.smoothstep(noise(x*.10,z*.13),-.30,.48))
      const snow=coat*(1-.66*T.MathUtils.smoothstep(grade,3,7))
      const shore=1-T.MathUtils.smoothstep(h,WATER+.12,WATER+1.45+lee*.65)
      const dry=T.MathUtils.smoothstep(noise(x*.021,z*.031),-.42,.28)
      const color=swatches.grass.clone()
        .lerp(swatches.sand,sand)
        .lerp(swatches.stone,cliffs)
        .lerp(swatches.snow,snow)
        .lerp(swatches.shore,shore)
        .lerp(swatches.lakebed,1-T.MathUtils.smoothstep(h,WATER-.64,WATER+.07))
        .multiplyScalar(.94+noise(x*.075,z*.075)*.094)
      pos.push(i*step,data[i*(n+1)+j],j*step)
      normals.push(normal.x,normal.y,normal.z)
      colors.push(color.r,color.g,color.b)
      biomes.push((1-sand)*(1-cliffs)*(1-shore),sand*(1-cliffs)*(1-shore),snow*(1-shore),dry)
      road.push(T.MathUtils.clamp(spurEdge(x,z),-6,6),quarry,cliffs*(1-snow)*(1-shore))
    }
    const emit=(a:number,b:number,c:number)=>{
      triangles.push(a,b,c)
      if(data[a]<WATER||data[b]<WATER||data[c]<WATER){
        for(const index of [a,b,c]){
          wet.push(pos[index*3],WATER,pos[index*3+2])
          depths.push(WATER-data[index])
        }
      }
    }
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const a=i*(n+1)+j,b=a+1,d=a+n+1,e=d+1
      emit(a,b,d);emit(b,e,d)
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(triangles)
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setAttribute('surfaceBlend',new T.Float32BufferAttribute(biomes,4))
    geo.setAttribute('spurDistance',new T.Float32BufferAttribute(road,3))
    const mesh=new T.Mesh(geo,ground)
    mesh.receiveShadow=lod===0
    group.add(mesh)
    if(wet.length){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(wet,3))
      g.setAttribute('bankDepth',new T.Float32BufferAttribute(depths,1));g.computeVertexNormals()
      group.add(new T.Mesh(g,water))
    }
    let body:R.RigidBody|undefined
    if(lod===0){
      body=this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(ox+SIZE/2,0,oz+SIZE/2))
      this.world.createCollider(R.ColliderDesc.heightfield(n,n,data,{x:SIZE,y:1,z:SIZE}),body)
    }
    if(lod===3)return {group,lod,edges:edges.join()}
    const rand=random(SEED+cx*45007+cz*35617)
    const placement=random(SEED+cx*27059+cz*51329)
    const scatteredCount=[44,26,12][lod]
    const count=[77,58,39][lod]
    const crownCount=[9,5,2][lod]
    const trees=new T.InstancedMesh(trunk,bark,count)
    const branches=new T.InstancedMesh(bough,bark,lod===0?count*8:1)
    const crowns=new T.InstancedMesh(crown,treeFoliage,count*crownCount)
    const conifers=new T.InstancedMesh(conifer,coniferFoliage,count)
    conifers.count=0
    const sprays=new T.InstancedMesh(sprayGeometry,leafSprigs,lod===0?count*crownCount*2:1)
    const rocks=new T.InstancedMesh(stone,rock,count), blades=new T.InstancedMesh(tuft,meadowGrass,lod===0?1590:1)
    const flowers=new T.InstancedMesh(bloom,white,lod===0?260:1)
    const gravel=new T.InstancedMesh(scree,white,lod===0?180:1)
    flowers.count=gravel.count=0
    trees.count=branches.count=crowns.count=sprays.count=rocks.count=blades.count=0
    const dummy=new T.Object3D(), color=new T.Color()
    const stamp=(mesh:T.InstancedMesh,x:number,y:number,z:number,sx:number,sy:number,sz:number, yaw:number)=>{
      dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,yaw,0)
      dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix)
    }
    const direction=new T.Vector3()
    const tip=new T.Vector3()
    for(let i=0;i<count;i++){
      const x=placement()*SIZE,z=placement()*SIZE,u=placement()
      const wx=x+ox,wz=z+oz,s=surfaceAt(wx,wz),y=height(wx,wz)
      const extra=i>=scatteredCount
      const grove=.67*noise(wx/72+2,wz/72-7)+.33*noise(wx/24-5,wz/36+2)
      const canopy=T.MathUtils.smoothstep(grove,-.22,.29)
      const meadow=trailheadMeadow(wx,wz)
      const clearing=T.MathUtils.smoothstep(meadow,.56,.96)
      const treeChance=(.12+.83*canopy)*(1-clearing*.86)
      if(s==='grass' && u<treeChance && (!extra||canopy>.58)){
        const h=3.5+placementHeight(wx,wz)*7.5
        const base=groundHeight(x,z)
        const family=noise(wx/104+3,wz/91)-T.MathUtils.smoothstep(y,20,61)*.42
        if(family<.21){
          const gold=family>-.015
          const size=h*(.89+u*.47)
          trees.setColorAt(trees.count,color.setHex(gold?0x796047:0x524e43))
          stamp(trees,x,base+size*.40,z,.63,size*.80,.63,u*7)
          conifers.setColorAt(conifers.count,color.setHex(gold?0xe2a93b:0x2f6757).multiplyScalar(.87+u*.30))
          stamp(conifers,x,base,z,size*(.85+u*.2),size,size*(.85+u*.2),u*12)
          if(body)this.world.createCollider(R.ColliderDesc.cylinder(size*.39,.31).setTranslation(x-SIZE/2,base+size*.35,z-SIZE/2),body)
          continue
        }
        const broadleaf=true
        const autumn=broadleaf && noise((x+ox)*.011+2,(z+oz)*.012-5)>-.13
        const palette=autumn?aspen:broadleaf?broadleafGreen:evergreen
        const width=h*(broadleaf?.265:.196)
        trees.setColorAt(trees.count,color.setHex(autumn?0xb5a58b:broadleaf?0x7d6450:0x665748))
        stamp(trees,x,base+h*.39,z,.66+h*.043,h*.79,.67+h*.04,u*7)
        for(let k=0;k<crownCount-1;k++){
          const fraction=k/(crownCount-1)
          const azimuth=u*6.28+k*2.39996
          const reach=width*(broadleaf?.82+.16*Math.sin(k*4.2):1.16-fraction*.72)
          const top=base+h*(broadleaf?.68+.18*fraction:.46+.42*fraction)
          tip.set(x+Math.cos(azimuth)*reach,top,z+Math.sin(azimuth)*reach)
          if(lod===0){
            const branchRoot=top-h*(broadleaf?.24:.14)
            direction.set(tip.x-x,tip.y-branchRoot,tip.z-z)
            dummy.position.set(x+direction.x*.5,branchRoot+direction.y*.5,z+direction.z*.5)
            const length=direction.length()
            dummy.quaternion.setFromUnitVectors(branchAxis,direction.divideScalar(length))
            const thickness=(1.1-fraction*.45)*(h*.106)
            dummy.scale.set(thickness,length,thickness)
            dummy.updateMatrix()
            branches.setColorAt(branches.count,color.setHex(autumn?0xaaa087:0x705842))
            branches.setMatrixAt(branches.count++,dummy.matrix)
          }
          color.setHex(palette[k%3]).multiplyScalar(.88+u*.36)
          crowns.setColorAt(crowns.count,color)
          const span=width*(broadleaf?.72:.83-fraction*.32)
          stamp(crowns,tip.x,tip.y,tip.z,span*1.12,span*(broadleaf?.80:.68),span*.86,azimuth)
          if(lod===0)for(let plane=0;plane<2;plane++){
            const yaw=azimuth+plane*Math.PI*.5
            color.setHex(autumn?0xcd9f4f:broadleaf?0x8eaa55:0x77976c).multiplyScalar(.91+u*.29)
            sprays.setColorAt(sprays.count,color)
            dummy.position.set(tip.x+Math.cos(yaw)*span*.17,tip.y+span*.08,tip.z+Math.sin(yaw)*span*.17)
            dummy.rotation.set(.31*Math.cos(k+plane),yaw,.38*Math.sin(azimuth+plane))
            dummy.scale.set(span*1.12,span*.88,span)
            dummy.updateMatrix();sprays.setMatrixAt(sprays.count++,dummy.matrix)
          }
        }
        color.setHex(palette[2]).multiplyScalar(.91+u*.31)
        crowns.setColorAt(crowns.count,color)
        stamp(crowns,x,base+h*.845,z,width*.89,h*(broadleaf?.155:.19),width*.83,u*7)
        if(body) this.world.createCollider(R.ColliderDesc.cylinder(h*.39,.31).setTranslation(x-SIZE/2,y+h*.35,z-SIZE/2),body)
      }else if(!extra && s!=='water' && s!=='dirt' && u>.78){
        const r=.35+rand()*1.5
        stamp(rocks,x,y+.12,z,r,r*.65,r*.8,u*7)
      }
    }
    if(lod===0){
      // Separate seed keeps mature trees in the same locations at every detail level.
      const scatter=random(SEED+cx*47053+cz*35831)
      const brush=new T.InstancedMesh(stone,white,76)
      brush.count=0
      for(let i=0;i<70;i++){
        const z=scatter()*SIZE,x=scatter()*SIZE
        const wx=ox+x,wz=oz+z
        if(surfaceAt(wx,wz)!=='grass'||noise(wx*.025,wz*.025)<-.22)continue
        const size=.27+scatter()*.46
        color.setHex([0x546444,0x637546,0x738750][i%3])
        brush.setColorAt(brush.count,color)
        stamp(brush,x,groundHeight(x,z)+size*.41,z,size*1.22,size*.96,size*.92,scatter()*6.28)
      }
      if(brush.count)group.add(brush)
      else brush.dispose()
      const plant=(x:number,z:number,scale:number,shade:number)=>{
        if(x<0||x>=SIZE||z<0||z>=SIZE)return
        const wx=x+ox,wz=z+oz
        const surface=surfaceAt(wx,wz)
        if(surface!=='grass'&&surface!=='mud')return
        const y=groundHeight(x,z)
        if(y<WATER-.03)return
        const green=1-T.MathUtils.smoothstep(noise(wx*.021,wz*.031),-.42,.28)
        color.setHex(meadowTints[shade%meadowTints.length]).lerp(meadowGreen,green*.72).multiplyScalar(.85+scatter()*.29)
        blades.setColorAt(blades.count,color)
        stamp(blades,x,y-.035,z,scale*1.38,scale,scale*1.38,scatter()*Math.PI*2)
        if(surface==='grass'&&flowers.count<240&&scatter()<.17){
          color.setHex([0xffe1aa,0xf2bb55,0xa490c8][shade%3])
          flowers.setColorAt(flowers.count,color)
          stamp(flowers,x+.13,y+scale*.62,z,.62,.34,.64,shade)
        }
      }
      // Tall colonies with a denser center, and shorter infill in the surrounding meadow.
      for(let patch=0;patch<34;patch++){
        const z=scatter()*SIZE
        const side=scatter()<.5?-1:1
        const x=patch<19?trail(oz+z)-ox+side*(7+scatter()*18):scatter()*SIZE
        const radius=2.7+scatter()*5
        const shade=Math.floor(scatter()*meadowTints.length)
        if(x<-radius||x>SIZE+radius)continue
        for(let i=0;i<36;i++){
          const angle=i*2.39996+scatter()*.37
          const distance=radius*Math.sqrt((i+scatter())/36)
          const px=x+Math.cos(angle)*distance,pz=z+Math.sin(angle)*distance
          const tall=1.24+scatter()*.62-distance/radius*.47
          plant(px,pz,tall,shade+i%2)
        }
      }
      for(let i=0;i<360;i++){
        const z=scatter()*SIZE
        const side=scatter()<.5?-1:1
        const x=i<190?trail(oz+z)-ox+side*(5.7+scatter()*18):scatter()*SIZE
        plant(x,z,.46+scatter()*.52,i)
      }
      const cell=32, spacing=1.02, samples=Math.ceil(cell/spacing)
      for(let pz=0;pz<SIZE;pz+=cell)for(let px=0;px<SIZE;px+=cell){
        const patch=new T.InstancedMesh(tuft,meadowGrass,samples*samples)
        patch.count=0
        for(let j=0;j<samples;j++)for(let i=0;i<samples;i++){
          const x=px+(i+scatter()*.88)*spacing,z=pz+(j+scatter()*.88)*spacing
          if(x>=px+cell||z>=pz+cell)continue
          const wx=ox+x,wz=oz+z,y=groundHeight(x,z)
          const surface=surfaceAt(wx,wz)
          if(y<WATER+.16||(surface!=='grass'&&surface!=='mud'))continue
          const drift=noise(wx*.077,wz*.077)
          if(drift<-.44)continue
          const meadow=trailheadMeadow(wx,wz)
          const sweep=T.MathUtils.smoothstep(noise(wx*.046,wz*.019),-.22,.47)
          const size=.53+scatter()**1.7*.80+drift*.28+meadow*sweep*.48
          const green=1-T.MathUtils.smoothstep(noise(wx*.021,wz*.031),-.42,.28)
          color.setHex(meadowTints[Math.floor(scatter()*meadowTints.length)]).lerp(meadowGreen,green*.72)
          patch.setColorAt(patch.count,color)
          stamp(patch,x,y-.055,z,1.55+scatter()*.58,size,1.55+scatter()*.58,scatter()*6.28)
        }
        if(!patch.count){patch.dispose();continue}
        patch.userData={worldX:ox+px+cell/2,worldZ:oz+pz+cell/2}
        group.add(patch);this.meadowPatches.add(patch)
      }
      for(let i=0;i<160;i++){
        const z=scatter()*SIZE
        const x=trail(oz+z)-ox+(scatter()-.5)*12
        if(x<0 || x>=SIZE)continue
        const h=groundHeight(x,z)
        if(h<WATER+.25)continue
        const r=.055+scatter()*.24
        color.setHex([0x9c8b6d,0xb6a58b,0x695b4e][i%3])
        gravel.setColorAt(gravel.count,color)
        stamp(gravel,x,h+.016,z,r,r*.51,r*.8,scatter()*6.28)
      }
    }
    for(const instances of [trees,branches,crowns,conifers,sprays,rocks,blades,flowers,gravel]){
      instances.castShadow=lod===0 && (instances===trees || instances===branches || instances===crowns || instances===conifers || instances===rocks)
      instances.receiveShadow=lod===0 && (instances===trees || instances===crowns || instances===conifers || instances===rocks)
      if(instances.count) group.add(instances)
      else instances.dispose()
    }
    return {group,lod,edges:edges.join(),body}
  }
}
