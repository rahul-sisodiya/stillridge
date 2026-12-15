import * as T from 'three'
import {updateWaterSky} from './landscape-materials'
type LightKey={time:number; top:string; horizon:string; key:string; fill:string; fog:string; sun:number; ambient:number; exposure:number; density:number}
const lightKeys:LightKey[]=[
  {time:1,top:'#202e49',horizon:'#526382',key:'#cedce7',fill:'#65799a',fog:'#546582',sun:.29,ambient:.88,exposure:1.09,density:.00102},
  {time:6.45,top:'#a7a1db',horizon:'#edcbdc',key:'#f4d8a9',fill:'#ababd0',fog:'#b5a1ca',sun:1.73,ambient:1.53,exposure:1.06,density:.00099},
  {time:12,top:'#cfe3ee',horizon:'#f2e8e6',key:'#f3e4c7',fill:'#8ba7c4',fog:'#c4b4cc',sun:2.85,ambient:1.88,exposure:1.03,density:.00069},
  {time:16.55,top:'#f6d8b8',horizon:'#ffb894',key:'#f2c184',fill:'#788ca9',fog:'#d29faf',sun:2.56,ambient:1.58,exposure:1.07,density:.00087},
  {time:18.15,top:'#9c668a',horizon:'#eda287',key:'#dda088',fill:'#777a9b',fog:'#a975a0',sun:.78,ambient:1.19,exposure:1.11,density:.00105},
  {time:25,top:'#202e49',horizon:'#526382',key:'#cedce7',fill:'#65799a',fog:'#546582',sun:.29,ambient:.88,exposure:1.09,density:.00102},
]
const palette=lightKeys.map(k=>({...k,top:new T.Color(k.top),horizon:new T.Color(k.horizon),key:new T.Color(k.key),
  fill:new T.Color(k.fill),fog:new T.Color(k.fog)}))
const shadowGround=new T.Color('#66557d')
const dayGround=new T.Color('#a58a69')
const vertical=new T.Vector3(0,1,0)
export class Lighting{
  private sky:T.Mesh
  private sunOrb:T.Mesh
  private moon:T.Mesh
  private sun=new T.DirectionalLight(0xffdcad,2.5)
  private hemi=new T.HemisphereLight(0xd5e2d2,0x68563d,2.1)
  private fog=new T.FogExp2(0xdcc89a,.002)
  private lastKey=''
  private sunDirection=new T.Vector3()
  private lightDirection=new T.Vector3()
  private shadowRight=new T.Vector3()
  private shadowUp=new T.Vector3()
  private anchor=new T.Vector3()
  private shadowSize=0
  tuning={exposure:1,fog:1,valleyHaze:.48,clouds:1,cloudSpeed:.0026,sunGlow:1,moonGlow:.75,
    light:1,fill:1,shadowSpan:58,shadowSoftness:2.4,vignette:1,headlamps:159,headlightGlow:.34,rim:.13}
  setShadowResolution(size:number){
    if(this.shadowSize===size)return
    this.shadowSize=size
    this.sun.shadow.mapSize.setScalar(size)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map=null
    this.sun.shadow.needsUpdate=true
  }
  constructor(scene:T.Scene,shadowSize:number){
    const sky=new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,fog:false,toneMapped:false,
      uniforms:{zenith:{value:palette[2].top.clone()},horizon:{value:palette[2].horizon.clone()},sunDir:{value:new T.Vector3()},glow:{value:1},night:{value:0},drift:{value:0},golden:{value:0},cloudCover:{value:1},sunGlow:{value:1},moonGlow:{value:.75}},
      vertexShader:'varying vec3 ray; void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 ray;
      uniform vec3 zenith,horizon,sunDir;
      uniform float glow,night,drift,golden,cloudCover,sunGlow,moonGlow;
      float hash(vec2 p){return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453);}
      float cloudNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      float ridge(float a, float scale, float seed) {
        float u=a*scale, cell=floor(u);
        float n=cloudNoise(vec2(u,seed));
        float peak=hash(vec2(cell,seed));
        float tip=.31+.36*hash(vec2(cell,seed+9.));
        float f=fract(u);
        float slope=max(0.,min(f/tip,(1.-f)/(1.-tip)));
        float tooth=smoothstep(0.,1.09,slope);
        float crags=cloudNoise(vec2(u*7.44,seed+7.));
        return n*.60+tooth*(.14+.23*peak)+crags*.095;
      }
      void main(){
        vec3 d=normalize(ray);
        vec3 c=mix(horizon,zenith,smoothstep(-.065,.335,d.y));
        float horizonWarm=pow(max(dot(d,sunDir),0.),12.)*(1.-smoothstep(.17,.53,d.y));
        c+=vec3(.40,.179,.054)*horizonWarm*glow*sunGlow;
        float halo=pow(max(dot(d,sunDir),0.),82.);
        c+=vec3(.43,.26,.10)*halo*glow*sunGlow;
        float lunar=pow(max(dot(d,-sunDir),0.),87.);
        c+=vec3(.17,.24,.37)*lunar*night*moonGlow;

        vec2 sheet=d.xz / (max(.08,d.y)+.25) * vec2(2.62,5.35)+vec2(drift,4.42);
        float cloudShape=cloudNoise(sheet)*.57+cloudNoise(sheet*2.4)*.29+cloudNoise(sheet*5.3)*.14;
        float cloud=smoothstep(.54,.73,cloudShape)*smoothstep(.065,.245,d.y);
        vec3 cloudBase=mix(vec3(.44,.57,.65),vec3(.67,.47,.36),golden);
        vec3 cloudTop=mix(vec3(.96,.98,.96),vec3(1.,.80,.63),golden);
        vec3 cloudColor=mix(cloudBase,cloudTop,smoothstep(.51,.68,cloudShape));
        cloudColor+=vec3(.14,.10,.06)*halo;
        c=mix(c,cloudColor,cloud*glow*.83*cloudCover);

        // Broad, distant ridges stay behind the streamed terrain, including in photo mode.
        float a=atan(d.x,-d.z);
        float north=pow(max(-d.z,0.),1.8);
        float skyline=.046 + ridge(a,4.3,2.2)*(.174+north*.112);
        float farEdge=(1.-smoothstep(skyline-.001,skyline+.002,d.y));
        float warp=cloudNoise(vec2(a*24.,d.y*28.));
        float facet=cloudNoise(vec2(a*68.+d.y*46.+warp*3.5,d.y*32.+5.));
        float ravine=cloudNoise(vec2(a*98.-d.y*84.+warp*4.,d.y*49.+1.));
        float alpine=smoothstep(.140,.238,d.y+facet*.053-ravine*.034);
        vec3 distant=mix(vec3(.23,.36,.45),vec3(.51,.34,.47),golden*.77);
        vec3 snow=mix(vec3(.74,.81,.78),vec3(.91,.75,.67),golden*.72);
        distant=mix(distant,snow,alpine*.64);
        distant=mix(distant,vec3(.067,.115,.178),night);
        distant*=.86+facet*.16+ravine*.12;
        float mist=1.-smoothstep(.035,skyline+.006,d.y);
        c=mix(c,mix(distant,horizon,mist*.56),farEdge*.94);
        float ridgeLine=.030+ridge(a+.62,3.7,16.4)*(.088+north*.089);
        float middleEdge=1.-smoothstep(ridgeLine-.0015,ridgeLine+.0035,d.y);
        vec3 mid=mix(vec3(.287,.408,.449),vec3(.43,.29,.40),golden);
        mid=mix(mid,vec3(.045,.086,.132),night);
        c=mix(c,mix(mid,horizon,(1.-smoothstep(-.014,.13,d.y))*.65),middleEdge*.85);

        float foot=.021+ridge(a-.46,5.5,29.13)*.066;
        vec3 foothills=mix(vec3(.198,.314,.353),vec3(.29,.306,.35),golden);
        foothills=mix(foothills,vec3(.032,.064,.112),night);
        float footFog=(1.-smoothstep(-.012,.097,d.y))*.67;
        c=mix(c,mix(foothills,horizon,footFog),(1.-smoothstep(foot-.001,foot+.002,d.y))*.84);

        vec2 uv=vec2(atan(d.z,d.x),asin(d.y))*148.;
        float stars=step(.986,hash(floor(uv)))*(1.-smoothstep(.025,.165,length(fract(uv)-.5)));
        c+=stars*night*(1.-farEdge)*smoothstep(.06,.30,d.y)*.67;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
    this.sky=new T.Mesh(new T.SphereGeometry(1700,32,18),sky)
    this.sky.frustumCulled=false;this.sky.renderOrder=-2;scene.add(this.sky)
    this.sunOrb=new T.Mesh(new T.SphereGeometry(16,20,12),new T.MeshBasicMaterial({color:0xffe9b8,fog:false,toneMapped:false}))
    this.moon=new T.Mesh(new T.SphereGeometry(12,18,10),new T.MeshBasicMaterial({color:0xdbe6ef,fog:false,toneMapped:false}))
    scene.add(this.sunOrb,this.moon,this.hemi,this.sun,this.sun.target)
    scene.fog=this.fog;scene.background=new T.Color(0xe0c69b)
    this.sun.castShadow=true
    this.setShadowResolution(shadowSize)
    this.sun.shadow.radius=this.tuning.shadowSoftness
    const s=this.sun.shadow.camera
    s.left=s.bottom=-52;s.right=s.top=52;s.near=1;s.far=240
    this.sun.shadow.normalBias=.075;this.sun.shadow.bias=-.00022
  }
  update(time:number,view:T.Vector3,car:T.Vector3,seconds:number){
    const t=this.tuning
    const hour=time<1?time+24:time
    let index=0
    while(index<palette.length-2&&hour>palette[index+1].time)index++
    const a=palette[index],b=palette[index+1]
    const blend=T.MathUtils.smoothstep(hour,a.time,b.time)
    const value=T.MathUtils.lerp
    const angle=(time-6)/24*Math.PI*2
    const direction=this.sunDirection.set(Math.cos(angle)*.72,Math.sin(angle),-.77).normalize()
    const day=T.MathUtils.smoothstep(direction.y,-.17,.27)
    const golden=(1-T.MathUtils.smoothstep(direction.y,.19,.51))*T.MathUtils.smoothstep(day,.21,.72)
    const u=(this.sky.material as T.ShaderMaterial).uniforms
    this.sky.position.copy(view)
    u.zenith.value.copy(a.top).lerp(b.top,blend)
    u.horizon.value.copy(a.horizon).lerp(b.horizon,blend)
    updateWaterSky(u.zenith.value,u.horizon.value)
    u.sunDir.value.copy(direction)
    u.glow.value=day;u.night.value=1-day;u.golden.value=golden
    u.cloudCover.value=t.clouds;u.sunGlow.value=t.sunGlow;u.moonGlow.value=t.moonGlow
    u.drift.value=seconds*t.cloudSpeed
    this.fog.color.copy(a.fog).lerp(b.fog,blend).lerp(u.horizon.value,.43)
    this.fog.density=value(a.density,b.density,blend)*t.fog
    this.sunOrb.position.copy(view).addScaledVector(direction,1210)
    this.sunOrb.visible=direction.y>.015
    this.moon.position.copy(view).addScaledVector(direction,-1220)
    this.moon.visible=direction.y<-.035
    this.sun.intensity=value(a.sun,b.sun,blend)*t.light
    this.sun.color.copy(a.key).lerp(b.key,blend)
    this.hemi.color.copy(a.fill).lerp(b.fill,blend)
    this.hemi.groundColor.copy(shadowGround).lerp(dayGround,day*.8)
    this.hemi.intensity=value(a.ambient,b.ambient,blend)*t.fill

    const source=this.lightDirection.copy(direction).multiplyScalar(direction.y<0?-1:1)
    source.y=Math.max(source.y,.09);source.normalize()
    this.shadowRight.crossVectors(vertical,source).normalize()
    this.shadowUp.crossVectors(source,this.shadowRight).normalize()
    const step=2*t.shadowSpan/this.shadowSize
    this.anchor.copy(car)
    for(const axis of [this.shadowRight,this.shadowUp]){
      const coordinate=car.dot(axis)
      this.anchor.addScaledVector(axis,Math.round(coordinate/step)*step-coordinate)
    }
    this.sun.position.copy(this.anchor).addScaledVector(source,115)
    this.sun.target.position.copy(this.anchor)
    this.sun.shadow.radius=t.shadowSoftness
    const camera=this.sun.shadow.camera
    if(camera.right!==t.shadowSpan){
      camera.right=camera.top=t.shadowSpan
      camera.left=camera.bottom=-t.shadowSpan
      camera.updateProjectionMatrix()
    }
    const key=`${Math.floor(car.x/2)}|${Math.floor(car.z/2)}|${Math.floor(time*40)}|${t.shadowSpan}|${t.shadowSoftness}`
    const changed=this.lastKey!==key
    this.lastKey=key
    return {golden,daylight:day,headlights:day<.49,shadow:changed,exposure:value(a.exposure,b.exposure,blend)*t.exposure}
  }
}
