import * as T from 'three'
import {paintedSign} from './decals'

const noise = `
float landscapeHash(vec2 p) {
  vec3 p3 = fract(p.xyx * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float landscapeNoise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(landscapeHash(cell), landscapeHash(cell + vec2(1,0)), f.x),
             mix(landscapeHash(cell + vec2(0,1)), landscapeHash(cell + 1.), f.x), f.y);
}
`

const horizonRange={value:960}
const valleyStrength={value:.48}
export function terrainAtmosphere(range:number,haze:number){
  horizonRange.value=range
  valleyStrength.value=haze
}
function positionShader(shader: {vertexShader:string,fragmentShader:string,uniforms:Record<string,T.IUniform>}) {
  shader.vertexShader = 'varying vec3 landPosition;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\nlandPosition = (modelMatrix * vec4(transformed,1.)).xyz;',
  )
  shader.uniforms.horizonRange=horizonRange
  shader.uniforms.valleyStrength=valleyStrength
  shader.fragmentShader = 'varying vec3 landPosition;\nuniform float horizonRange,valleyStrength;\n'
    + noise + shader.fragmentShader.replace('#include <fog_fragment>', `
    #if defined(USE_FOG) && defined(FOG_EXP2)
      float distanceToGround=length(cameraPosition-landPosition);
      float layerHeight=mix(cameraPosition.y,landPosition.y,.64);
      float basin=1.-smoothstep(15.,121.,layerHeight);
      float density=fogDensity*(1.+basin*valleyStrength);
      float haze=1.-exp(-density*density*distanceToGround*distanceToGround);
      float edgeDistance=max(abs(cameraPosition.x-landPosition.x),abs(cameraPosition.z-landPosition.z));
      float horizon=smoothstep(horizonRange*.67,horizonRange,edgeDistance);
      float dissolve=smoothstep(horizonRange*.94,horizonRange,edgeDistance);
      float horizonDither=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      if(horizonDither<dissolve)discard;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,max(haze,horizon));
    #else
      #include <fog_fragment>
    #endif
    `)
}

function terrainGrain(){
  const size=128
  const pixels=new Uint8Array(size*size*4)
  const hash=(x:number,y:number)=>{
    const bits=Math.imul(x+971,0x24da3419)^Math.imul(y+127,0x588fc917)
    return (Math.imul(bits^(bits>>>16),0x63d83595)>>>0)/4294967296
  }
  const lattice=(x:number,y:number,cells:number)=>{
    const px=Math.floor(x),py=Math.floor(y)
    let fx=x-px,fy=y-py
    fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
    const at=(i:number,j:number)=>hash(i%cells,j%cells)
    return T.MathUtils.lerp(T.MathUtils.lerp(at(px,py),at(px+1,py),fx),
      T.MathUtils.lerp(at(px,py+1),at(px+1,py+1),fx),fy)
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,u=x/size,v=y/size
    const stone=lattice(u*11,v*11,11)
    const loam=lattice(u*36,v*36,36)
    pixels[i]=Math.round((stone*.64+loam*.36)*255)
    pixels[i+1]=Math.round((loam*.55+hash(x,y)*.45)*255)
    pixels[i+2]=Math.round((lattice(u*8,v*8,8)*.72+lattice(u*17,v*17,17)*.28)*255)
    pixels[i+3]=255
  }
  const texture=new T.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.anisotropy=4;texture.needsUpdate=true
  return texture
}
const grainMap=terrainGrain()

export const ground = new T.MeshLambertMaterial({vertexColors:true})
ground.onBeforeCompile = shader => {
  positionShader(shader)
  shader.vertexShader='attribute vec4 surfaceBlend;\nattribute vec3 spurDistance;\nvarying vec4 biomeBlend;\nvarying vec3 roadBlend;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nbiomeBlend=surfaceBlend;\nroadBlend=spurDistance;',
  )
  shader.uniforms.grainMap={value:grainMap}
  shader.fragmentShader='uniform sampler2D grainMap;\nvarying vec4 biomeBlend;\nvarying vec3 roadBlend;\n'+shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 p = landPosition.xz;
    float mottled = landscapeNoise(p * .38);
    vec3 details=texture2D(grainMap,vec2(p.x*.117+p.y*.039,p.y*.12-p.x*.038)).rgb;
    float grit=details.g-.5;
    float grain=(texture2D(grainMap,p*.76).g-.5)*.23;
    float distanceFade = 1. - smoothstep(38., 180., length(cameraPosition - landPosition));
    float path = 26. * sin(p.y / 105.) + 14. * sin(p.y / 49.);
    float crossTrack = abs(p.x - path);
    float edge = 3.85 + (landscapeNoise(p*.26)-.5)*2.5;
    float secondary=1.-smoothstep(-1.3,1.6,roadBlend.x+(mottled-.5)*1.4);
    float trail = max(secondary,1.-smoothstep(edge-1.2,edge+1.7,crossTrack)) * smoothstep(6.45,7.75,landPosition.y);
    float rut = (1.-smoothstep(.19,.52,abs(crossTrack-1.03))) * (.55 + .45*mottled);
    float pebbles = smoothstep(.58,.83,details.r*.52+details.g*.48);
    float wet=1.-smoothstep(7.1,9.3,landPosition.y);
    vec3 earth = mix(vec3(.23,.145,.078),vec3(.54,.394,.227),mottled);
    earth=mix(earth,vec3(.20,.139,.091),wet*.57);
    float erosion=sin(p.y*2.2+p.x*.46+details.b*3.);
    earth*=1.+erosion*rut*.081*distanceFade;
    earth *= 1. - .29*rut;
    earth += pebbles*.115*distanceFade;
    diffuseColor.rgb = mix(diffuseColor.rgb * (.81 + mottled*.36),earth,trail*.92);
    diffuseColor.rgb *= 1. + (grit*.20 + grain)*distanceFade;
    float groundCover = 1. - trail;
    float meadow = biomeBlend.x * groundCover;
    float sand = biomeBlend.y * groundCover;
    float snow = biomeBlend.z * groundCover;
    float softWind = landscapeNoise(p * .075);
    float ripple = dot(p, vec2(2.35,1.36)) + landscapeNoise(p*.29)*2.9 + softWind*4.;
    float ripples = sin(ripple) * .103 + sin(2.*ripple)*.018;
    vec3 sandTint = mix(vec3(.64,.42,.22),vec3(.81,.63,.38),softWind);
    sandTint *= 1. + (ripples + grit*.14)*distanceFade;
    diffuseColor.rgb = mix(diffuseColor.rgb,sandTint,sand*.59);
    vec3 powder = mix(vec3(.66,.75,.82),vec3(.96,.975,1.),.38+.62*softWind);
    float drifts = sin(dot(p,vec2(.31,.51)) + softWind*4.5)*.039;
    float crystals = step(.986,landscapeHash(floor(p*25.)))*.12;
    powder *= 1. + drifts + (crystals+grit*.078)*distanceFade;
    diffuseColor.rgb = mix(diffuseColor.rgb,powder,snow*.81);
    float fibers = landscapeNoise(p*vec2(7.,3.5));
    float groundMoss=smoothstep(.39,.74,details.b*.46+softWind*.54);
    diffuseColor.rgb*=1.+meadow*((fibers-.5)*.18*distanceFade+(softWind-.5)*.23);
    float dryMeadow = smoothstep(.34,.72,softWind*.72+mottled*.28);
    vec3 straw = mix(vec3(.36,.205,.060),vec3(.61,.421,.139),.46*details.b+.54*softWind);
    vec3 meadowTint=mix(vec3(.228,.278,.093)*(.84+softWind*.32),straw,.24+.76*biomeBlend.w);
    diffuseColor.rgb=mix(diffuseColor.rgb,meadowTint,meadow*(.74+dryMeadow*.17));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.76,1.08,.72),meadow*groundMoss*.11);
    float roots = smoothstep(.38,.75,landscapeNoise(p*.94));
    diffuseColor.rgb *= 1. - meadow*.15*roots*distanceFade;
    float layers=sin(landPosition.y*.94+p.x*.076+p.y*.034+softWind*4.);
    float rock=max(roadBlend.y,roadBlend.z)*groundCover;
    vec3 slate=mix(vec3(.19,.208,.225),vec3(.39,.367,.324),softWind*.67+details.r*.33);
    slate *= 1.+layers*.075+(grit*.31+grain)*distanceFade;
    diffuseColor.rgb=mix(diffuseColor.rgb,slate,rock*.66);
  
  `)
}

const clock = {value:0}
const waterDaylight={value:1}
const waterZenith={value:new T.Color('#cfe3ee')}
const waterHorizon={value:new T.Color('#f2e8e6')}
export function updateWaterSky(zenith:T.Color,horizon:T.Color){
  waterZenith.value.copy(zenith)
  waterHorizon.value.copy(horizon)
}
const grassReach={value:58}
const grassWind={value:1}
const grassHeight={value:1}
const grassVehicle={value:new T.Vector3()}
const grassPath={value:null as T.Texture|null}
export function meadowMotion(position:T.Vector3,reach:number,wind:number,height:number,path:T.Texture){
  grassPath.value=path
  grassReach.value=reach;grassWind.value=wind;grassHeight.value=height;grassVehicle.value.copy(position)
}
export function updateLandscapeTime(seconds:number,time:number){
  clock.value=seconds
  waterDaylight.value=T.MathUtils.smoothstep(Math.sin((time-6)/24*Math.PI*2),-.12,.34)
}
export const meadowGrass = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
meadowGrass.onBeforeCompile = shader => {
  shader.uniforms.landscapeTime=clock
  shader.uniforms.grassReach=grassReach
  shader.uniforms.grassWind=grassWind
  shader.uniforms.grassHeight=grassHeight
  shader.uniforms.grassVehicle=grassVehicle
  shader.uniforms.grassPath=grassPath
  shader.vertexShader='uniform float landscapeTime,grassWind,grassHeight;\nuniform vec3 grassVehicle;\nuniform sampler2D grassPath;\nvarying float bladeDistance,bladeTip;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vec3 root = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
    bladeDistance=length(root.xz-cameraPosition.xz);
    bladeTip=position.y;
    float lean = transformed.y * transformed.y;
    float gust = sin(landscapeTime * 2.25 + dot(root.xz,vec2(.24,.17)))
               + sin(landscapeTime * 3.4 + root.z*.43)*.24;
    float fieldWave=sin(landscapeTime*1.4+dot(root.xz,vec2(.077,.052)));
    transformed.x += lean * (gust*.12+fieldWave*.23)*grassWind;
    transformed.z += lean * (gust*.07+fieldWave*.14)*grassWind;
    vec2 away=root.xz-grassVehicle.xz;
    float press=(1.-smoothstep(.6,2.5,length(away)))*(1.-smoothstep(1.9,3.,abs(root.y-grassVehicle.y)));
    float trail=texture2D(grassPath,root.xz/64.).r*(1.-smoothstep(25.,29.,max(abs(away.x),abs(away.y))));
    press=max(press,trail);
    vec2 lay=normalize(root.xz-grassVehicle.xz+vec2(.0001));
    mat4 bladeToWorld=modelMatrix*instanceMatrix;
    vec2 localAway=vec2(dot(lay,normalize(bladeToWorld[0].xz)),dot(lay,normalize(bladeToWorld[2].xz)));
    vec2 localLay=mix(normalize(position.xz+vec2(.0001)),localAway,.52);
    transformed.xz+=localLay*lean*press*.58;
    transformed.y*=grassHeight*(1.-press*.61);
  `)
  shader.fragmentShader='uniform float grassReach;\nvarying float bladeDistance,bladeTip;\n'+shader.fragmentShader.replace(
    '#include <alphatest_fragment>',`
    #include <alphatest_fragment>
    float edgeFade=smoothstep(grassReach*.76,grassReach,bladeDistance);
    float pattern=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    if(pattern<edgeFade)discard;
    `).replace('#include <opaque_fragment>',`
    outgoingLight += diffuseColor.rgb*(.11+.28*smoothstep(.2,1.,bladeTip));
    #include <opaque_fragment>
    `)
}
export const water = new T.MeshPhongMaterial({
  color:0x639e9d,transparent:true,opacity:.78,depthWrite:false,shininess:135,
})
water.onBeforeCompile = shader => {
  positionShader(shader)
  shader.uniforms.waterClock = clock
  shader.uniforms.waterDaylight = waterDaylight
  shader.uniforms.waterZenith = waterZenith
  shader.uniforms.waterHorizon = waterHorizon
  shader.vertexShader='attribute float bankDepth;\nvarying float shoreDepth;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nshoreDepth=bankDepth;',
  )
  shader.fragmentShader = 'uniform float waterClock, waterDaylight;\nuniform vec3 waterZenith,waterHorizon;\nvarying float shoreDepth;\n' + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
    #include <normal_fragment_begin>
    vec2 p = landPosition.xz;
    float breezy=landscapeNoise(p*.22+waterClock*.055);
    float waveA = dot(p,vec2(1.04,.53)) + waterClock*1.3 + breezy*2.6;
    float waveB = dot(p,vec2(-1.7,1.48)) - waterClock*1.86 + breezy*1.2;
    float waveC = dot(p,vec2(3.8,2.1)) + waterClock*2.2;
    float openWater=smoothstep(.02,.92,shoreDepth);
    float chop=mix(.42,1.,openWater)*mix(.68,1.2,breezy);
    vec3 ripple = normalize(vec3((cos(waveA)*.039+cos(waveB)*.027)*chop,1.,(sin(waveA)*.037+cos(waveC)*.025)*chop));
    normal = normalize(mat3(viewMatrix)*ripple);
    float facing = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float reflection = pow(1.-facing,3.);
    vec3 reflectedRay=reflect(-normalize(vViewPosition),normal);
    float reflectedHeight=dot(reflectedRay,mat3(viewMatrix)*vec3(0.,1.,0.));
    vec3 reflectedSky=mix(waterHorizon,waterZenith,smoothstep(0.,.44,reflectedHeight));
    float breeze = landscapeNoise(p*.16+waterClock*.045);
    diffuseColor.rgb *= .62 + breeze*.29;
    diffuseColor.rgb = mix(diffuseColor.rgb,reflectedSky*vec3(.46,.64,.70),reflection*.70);
    float shallows=1.-smoothstep(.10,1.06,shoreDepth);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.46,.37),shallows*.43);
    float ribbon=1.-smoothstep(.035,.14,abs(shoreDepth-.09-.042*sin(waveA)));
    float brokenEdge=smoothstep(.28,.69,landscapeNoise(p*.92+waterClock*.09));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.74,.58),ribbon*brokenEdge*.45);
    float glints=pow(max(0.,sin(waveC+sin(waveB)*.83)),11.)*pow(breeze,2.);
    diffuseColor.rgb += glints*.065*waterDaylight;
    diffuseColor.a = mix(.52,.91,reflection*.82+openWater*.18)*smoothstep(-.02,.13,shoreDepth);
  `)
}

export const treeFoliage = new T.MeshLambertMaterial({color:0xffffff})
treeFoliage.onBeforeCompile = shader => {
  shader.vertexShader='varying vec3 leafPosition;\nvarying float leafHeight;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', `
    #include <begin_vertex>
    leafPosition=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    leafHeight=transformed.y;
    `,
  )
  shader.fragmentShader='varying vec3 leafPosition;\nvarying float leafHeight;\n'+noise+shader.fragmentShader.replace(
    '#include <color_fragment>', `
    #include <color_fragment>
    vec2 leafUV=leafPosition.xz+leafPosition.y*vec2(.71,-.63);
    float sprays=landscapeNoise(leafUV*3.5);
    float flecks=landscapeHash(floor(leafUV*28.));
    float detail=1.-smoothstep(20.,105.,length(cameraPosition-leafPosition));
    float lightTips=smoothstep(.42,.84,sprays);
    diffuseColor.rgb *= .77 + leafHeight*.13 + lightTips*.33 + (flecks-.5)*detail*.22;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.24,1.13,.76),lightTips*.58);
    `,
  )
}

export const leafSprigs = new T.MeshLambertMaterial({
  map: paintedSign(256,256,ctx=>{
    ctx.translate(128,137)
    for(let twig=0;twig<9;twig++){
      ctx.save()
      ctx.rotate(twig*2.39996)
      const length=63+(twig*17)%54
      ctx.strokeStyle='#7b855d'
      ctx.lineWidth=2.4
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.quadraticCurveTo(-9,-length*.48,4,-length)
      ctx.stroke()
      for(let pair=0;pair<6;pair++){
        const t=(pair+1)/7
        const y=-length*t
        for(const side of [-1,1]){
          ctx.save()
          ctx.translate(side*3-4*Math.sin(t*Math.PI),y)
          ctx.rotate(side*(.62+.23*Math.sin(pair*2.1+twig)))
          const span=(11+(pair*3+twig*5)%11)*(1-t*.36)
          ctx.fillStyle=['#a5b778','#bcc88b','#d1d8a7','#899d63'][(pair+twig*2+(side+1)/2)%4]
          ctx.beginPath()
          ctx.moveTo(0,0)
          ctx.bezierCurveTo(-span*.57,-span*.43,-span*.33,-span*.91,0,-span)
          ctx.bezierCurveTo(span*.61,-span*.75,span*.46,-span*.23,0,0)
          ctx.fill()
          ctx.restore()
        }
      }
      ctx.restore()
    }
  }),
  side:T.DoubleSide,
  alphaTest:.37,
})

const viewSubject={value:new T.Vector3()}
const viewFade={value:0}
export function foliageSightline(subject:T.Vector3,enabled:boolean,radius:number){
  viewSubject.value.copy(subject)
  viewSubject.value.y+=.85
  viewFade.value=enabled?radius:0
}

export function fadeCameraFoliage(material:T.MeshLambertMaterial){
  const original=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|chase-clearance'
  material.onBeforeCompile=(shader,renderer)=>{
    original.call(material,shader,renderer)
    shader.uniforms.viewSubject=viewSubject
    shader.uniforms.viewFade=viewFade
    shader.vertexShader='varying vec3 cameraFoliage;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      cameraFoliage=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      `,
    )
    shader.fragmentShader='varying vec3 cameraFoliage;\nuniform vec3 viewSubject;\nuniform float viewFade;\n'
      +shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      if(viewFade>.01){
        vec3 sight=viewSubject-cameraPosition;
        vec3 offset=cameraFoliage-cameraPosition;
        float fraction=dot(offset,sight)/max(dot(sight,sight),.001);
        if(fraction>=0.&&fraction<1.02){
          float radius=viewFade*(.68+.32*fraction);
          float clear=1.-smoothstep(radius*.58,radius,length(offset-sight*fraction));
          float noise=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          if(noise<clear*.90)discard;
        }
      }
      `)
  }
}
fadeCameraFoliage(treeFoliage)
fadeCameraFoliage(leafSprigs)

export const coniferFoliage=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
fadeCameraFoliage(coniferFoliage)
