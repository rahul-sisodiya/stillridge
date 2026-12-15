import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import GUI from 'three/addons/libs/lil-gui.module.min.js'
import {Terrain,height,drivingHeight,WATER} from './terrain'
import {viewQuality,type ViewQuality} from './view-quality'
import {foliageSightline,meadowMotion,terrainAtmosphere,updateLandscapeTime} from './landscape-materials'
import {Vehicle,paints,rigs,type Setup} from './vehicle'
import {CameraRig} from './camera'
import {Input} from './input'
import {Lighting} from './lighting'
import {SkyLife} from './sky-life'
import {Soundscape} from './audio'
import {LocalRadio} from './local-radio'
import {TrialMarkers} from './trial-markers'
import {activeTrial,checkGate,trials} from './trials'
import {GrassTracks} from './grass-tracks'
import {TireMarks} from './tire-marks'
import {Particles} from './particles'
import {WorldObjects,landmarks} from './world-objects'
import {load,save} from './save'
import {TrailMap,explore} from './map'
import {mount,HUD,el,icon} from './hud'
import './style.css'

const STEP=1/60
async function start(){
  mount(el('#app'))
  const viewport=el('#viewport')
  const progress=load()
  const hud=new HUD(progress)
  const persist=()=>save(progress)
  const map=new TrailMap(el<HTMLCanvasElement>('#map'),progress,persist)
  const mobile=matchMedia('(pointer: coarse)').matches
  const renderer=new T.WebGLRenderer({antialias:!mobile,powerPreference:'high-performance'})
  const sceneOptions={
    quality:progress.viewQuality&&Object.hasOwn(viewQuality,progress.viewQuality)?progress.viewQuality:(mobile?'Low':'Medium') as ViewQuality,
    pauseSun:false,wind:1,grassHeight:1,grassRecovery:8,
  }
  let preset=viewQuality[sceneOptions.quality]
  let nativeRatio=Math.min(devicePixelRatio,preset.pixelRatio)
  let minimumRatio=Math.min(nativeRatio,mobile?.68:.76)
  let renderRatio=nativeRatio, slowSamples=0, fastSamples=0
  renderer.setPixelRatio(renderRatio)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=mobile?T.PCFShadowMap:T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.07
  viewport.append(renderer.domElement)
  await R.init()
  const scene=new T.Scene()
  const world=new R.World({x:0,y:-9.81,z:0})
  world.timestep=STEP
  const terrain=new Terrain(scene,world,preset.chunks)
  terrain.update(progress.position.x,progress.position.z,true)
  world.step()
  const initial=progress.position
  let car=new Vehicle(scene,world,progress.setup,{x:initial.x,y:drivingHeight(initial.x,initial.z)+.92,z:initial.z},initial.yaw)
  const rig=new CameraRig(renderer.domElement,world)
  const lighting=new Lighting(scene,preset.shadow)
  const skyLife=new SkyLife(scene)
  const objects=new WorldObjects(scene,world)
  const particles=new Particles(scene)
  const tireMarks=new TireMarks(scene)
  const grassTracks=new GrassTracks()
  const trialMarkers=new TrialMarkers(scene)
  const audio=new Soundscape()
  const input=new Input(action)
  const visited=new Set(progress.seen)
  let camp:ReturnType<WorldObjects['camp']>|undefined
  let gui:GUI|undefined
  let debug=false
  let forceHeadlights=false
  let hideHUD=false
  let photoReturn:typeof rig.mode='chase'
  let telemetry=0, saveClock=0, accumulator=0, last=performance.now()
  let wasAirborne=false,impactVelocity=0,shadowClock=0,golden=0
  const performanceStats={fps:60,triangles:0,drawCalls:0}
  let statsTime=0,statsFrames=0
  const markerMaterial=new T.MeshBasicMaterial({color:0xecc282,transparent:true,opacity:.92,depthTest:false})
  const marker=new T.Mesh(new T.OctahedronGeometry(.65),markerMaterial)
  marker.visible=false;marker.renderOrder=3;scene.add(marker)

  function resize(){
    const w=viewport.clientWidth,h=viewport.clientHeight
    renderer.setSize(w,h)
    rig.camera.aspect=w/Math.max(1,h);rig.camera.updateProjectionMatrix()
  }
  window.addEventListener('resize',resize)
  function setQuality(quality:ViewQuality){
    sceneOptions.quality=quality
    preset=viewQuality[quality]
    progress.viewQuality=quality
    nativeRatio=Math.min(devicePixelRatio,preset.pixelRatio)
    minimumRatio=Math.min(nativeRatio,mobile?.68:.76)
    renderRatio=nativeRatio
    slowSamples=fastSamples=0
    renderer.setPixelRatio(renderRatio)
    terrain.setViewRadius(preset.chunks)
    terrain.meadow.reach=quality==='Low'?42:quality==='High'?74:58
    rig.camera.far=preset.far
    lighting.setShadowResolution(preset.shadow)
    renderer.shadowMap.needsUpdate=true
    el<HTMLSelectElement>('#view-quality').value=quality
    resize()
  }
  setQuality(sceneOptions.quality)
  el<HTMLSelectElement>('#view-quality').addEventListener('change',event=>{
    const value=(event.target as HTMLSelectElement).value
    if(Object.hasOwn(viewQuality,value)){setQuality(value as ViewQuality);persist()}
  })
  function changeSetup(key:keyof Setup,value:Setup[keyof Setup]){
    const rebuild=key==='rig'||key==='rack'||key==='paint'||key==='tire'
    const next={...car.setup,[key]:value}
    if(rebuild){
      const p=car.body.translation(),yaw=car.yaw()
      const tuning={...car.tuning},surfaceTuning=car.surfaces,low=car.low
      car.dispose()
      car=new Vehicle(scene,world,next,{x:p.x,y:Math.max(p.y,drivingHeight(p.x,p.z)+.9),z:p.z},yaw)
      Object.assign(car.tuning,tuning);car.surfaces=surfaceTuning;car.updateChassis();car.low=low
      if(debug)buildDebug()
    }else Object.assign(car.setup,next)
    progress.setup=car.setup
    hud.garage(car.setup);persist()
  }
  function buildDebug(){
    gui?.destroy()
    gui=new GUI({title:'Stillridge tuning',width:290})
    const view=gui.addFolder('Camera and atmosphere')
    view.add(sceneOptions,'quality',Object.keys(viewQuality) as ViewQuality[]).name('Quality preset').listen().onChange(setQuality)
    view.add(progress,'time',0,23.99,.01).name('Time of day').listen()
    view.add(sceneOptions,'pauseSun').name('Pause clock')
    view.add(terrain.meadow,'reach',26,90,1).name('Grass draw range (m)').listen()
    view.add(sceneOptions,'wind',0,2,.05).name('Meadow wind')
    view.add(sceneOptions,'grassHeight',.55,1.35,.01).name('Grass height multiplier')
    view.add(sceneOptions,'grassRecovery',2,18,.5).name('Grass recovery (s)')
    const camera=view.addFolder('Chase camera')
    for(const [key,min,max,step,label] of [
      ['distance',6,22,.1,'Follow distance (m)'],['height',2.5,9,.1,'Camera height (m)'],
      ['lookAhead',2,16,.1,'Look-ahead (m)'],['velocityLead',0,1,.01,'Velocity look-ahead (s)'],
      ['follow',1,12,.1,'Position response (/s)'],['aim',1,12,.1,'Aim response (/s)'],
      ['heading',1,15,.1,'Heading response (/s)'],['clearance',.4,1.6,.01,'Ground clearance (m)'],
      ['fov',35,70,.5,'Base FOV (°)'],['speedFov',0,10,.1,'Speed FOV (°)'],
      ['photoFov',25,80,.5,'Photo FOV (°)'],['goldenDrop',0,1.2,.01,'Golden-hour drop (m)'],
      ['foliageClearance',0,3,.05,'Foliage clearance (m)'],
    ] as const) camera.add(rig.tuning,key,min,max,step).name(label).listen()
    const atmosphere=view.addFolder('Light and haze')
    for(const [key,min,max,step,label] of [
      ['exposure',.7,1.4,.01,'Exposure multiplier'],['fog',.4,2,.01,'Fog density multiplier'],
      ['valleyHaze',0,1.2,.01,'Lowland haze'],['clouds',0,1,.01,'Cloud opacity'],
      ['cloudSpeed',0,.015,.0001,'Cloud drift'],['sunGlow',0,2,.01,'Solar halo'],
      ['moonGlow',0,1.6,.01,'Lunar halo'],['light',.4,1.6,.01,'Key light'],
      ['fill',.4,1.6,.01,'Sky fill'],['shadowSpan',35,90,1,'Shadow half-width (m)'],
      ['shadowSoftness',.6,5,.1,'Shadow softness'],['vignette',0,1.2,.01,'Vignette'],
      ['headlamps',70,260,1,'Headlamp intensity'],['headlightGlow',0,.8,.01,'Headlamp glow'],
      ['rim',0,.25,.005,'Vehicle rim light'],
    ] as const) atmosphere.add(lighting.tuning,key,min,max,step).name(label)
    const compositions=view.addFolder('Reference views')
    const frames=[
      {name:'Lavender lake morning',x:237,z:-360,lift:3.7,toX:349,toZ:-378,time:6.45},
      {name:'Peach hillside',x:-13,z:32,lift:4.1,toX:-15,toZ:-57,time:16.55},
      {name:'Lookout at dusk',x:-17,z:-63,lift:3.1,toX:-44,toZ:-96,time:18.15},
      {name:'Pale alpine field',x:-960,z:-1140,lift:22,toX:-883,toZ:-1155,time:12},
    ]
    for(const frame of frames)compositions.add({open:()=>{
      if(rig.mode!=='photo')photoReturn=rig.mode
      open('');progress.time=frame.time
      rig.compose(frame.x,frame.z,frame.lift,frame.toX,frame.toZ)
      terrain.update(frame.x,frame.z,true)
      setVisibility()
      queueMicrotask(()=>{if(debug)action('debug')})
    }},'open').name(frame.name)
    compositions.close()
    camera.close();atmosphere.close();view.close()
    const suspension=gui.addFolder('Suspension')
    suspension.add(car.setup,'height',.18,.65,.01).name('Rest length (m)')
    suspension.add(car.setup,'stiffness',10,55,.5).name('Spring stiffness')
    suspension.add(car.tuning,'travel',.08,.65,.01).name('Travel (m)')
    suspension.add(car.tuning,'compression',.5,10,.1).name('Compression damping')
    suspension.add(car.tuning,'damping',.5,10,.1).name('Rebound damping')
    suspension.add(car.tuning,'maxForce',4000,28000,100).name('Force limit (N)')
    const drivetrain=gui.addFolder('Drivetrain and grip')
    drivetrain.add(car.setup,'gearing',.55,1.6,.01).name('Gear multiplier')
    drivetrain.add(car.setup,'drive',['4WD','FWD','RWD']).name('Driven wheels')
    drivetrain.add(car.setup,'differential').name('Lock differential')
    drivetrain.add(car.setup,'assist').name('Steering assist')
    drivetrain.add(car.tuning,'steering',.2,.85,.01).name('Max steer (rad)')
    drivetrain.add(car.tuning,'traction',.5,1.8,.01).name('Grip multiplier')
    drivetrain.add(car.tuning,'rollDrag',0,3,.01).name('Rolling drag')
    drivetrain.add(car.tuning,'power',.4,1.8,.01).name('Torque multiplier')
    drivetrain.add(car.tuning,'speedTorque',0,.8,.01).name('High-range passing torque')
    drivetrain.add(car.tuning,'climbTorque',0,1.5,.01).name('Low-speed climb torque')
    drivetrain.add(car.tuning,'climbGrip',1,3,.01).name('Uphill grip multiplier')
    drivetrain.add(car.tuning,'brake',8,85,1).name('Braking impulse')
    suspension.add(car.tuning,'antiRoll',0,8000,100).name('Anti-roll (N/m)')
    const chassis=gui.addFolder('Chassis')
    const updateChassis=()=>car.updateChassis()
    chassis.add(car.tuning,'massScale',.65,1.65,.01).name('Mass multiplier').onChange(updateChassis)
    chassis.add(car.tuning,'centerOfMass',-.57,.08,.01).name('Center of mass (m)').onChange(updateChassis)
    chassis.add(car.tuning,'linearDamping',0,.5,.005).name('Linear damping').onChange(updateChassis)
    chassis.add(car.tuning,'angularDamping',0,1.2,.01).name('Angular damping').onChange(updateChassis)
    chassis.add(car.tuning,'recoveryCooldown',0,2,.05).name('Recovery cooldown (s)')
    const controls=gui.addFolder('Pedals and steering')
    controls.add(car.tuning,'throttleRise',1,22,.1).name('Throttle rise (/s)')
    controls.add(car.tuning,'throttleFall',1,24,.1).name('Throttle release (/s)')
    controls.add(car.tuning,'steerResponse',1,20,.1).name('Steering response (/s)')
    controls.add(car.tuning,'steerReturn',1,20,.1).name('Steering return (/s)')
    controls.add(car.tuning,'steerSpeed',12,75,1).name('Steering assist (km/h)')
    controls.add(car.tuning,'brakeResponse',2,30,.1).name('Brake response (/s)')
    controls.add(car.tuning,'handbrake',10,140,1).name('Rear handbrake')
    controls.add(car.tuning,'engineBrake',0,9,.1).name('Engine braking')
    controls.add(car.tuning,'hillHold',0,44,1).name('Hill hold strength')
    controls.add(car.tuning,'hillRelease',0,1.3,.02).name('Hill hold release (s)')
    drivetrain.add(car.tuning,'gripRecovery',2,30,.25).name('Grip recovery (/s)')
    drivetrain.add(car.tuning,'tractionLimit',.30,1.05,.01).name('Drive force per wheel load')
    drivetrain.add(car.tuning,'lowRatio',1.05,3.8,.01).name('Low-range ratio')
    drivetrain.add(car.tuning,'topSpeed',30,175,1).name('High range (km/h)')
    drivetrain.add(car.tuning,'lowSpeed',10,55,1).name('Low range (km/h)')
    drivetrain.add(car.tuning,'reverseSpeed',8,34,1).name('Reverse (km/h)')
    drivetrain.add(car.tuning,'upshift',3300,4900,25).name('Upshift RPM')
    drivetrain.add(car.tuning,'downshift',1000,2700,25).name('Downshift RPM')
    drivetrain.add(car.tuning,'shiftSeconds',0,.6,.01).name('Shift duration (s)')
    drivetrain.add(car.tuning,'waterDrag',0,2.4,.04).name('Water drag (/s)')
    const materials=gui.addFolder('Surface grip and drag')
    for(const [name,material] of Object.entries(car.surfaces)){
      const surface=materials.addFolder(name)
      surface.add(material,'grip',.30,3.5,.01).name('Friction slip')
      surface.add(material,'roll',0,9,.05).name('Rolling resistance')
      surface.close()
    }
    chassis.close();materials.close();controls.close()
    const motion=gui.addFolder('Telemetry')
    motion.add(car,'speed').name('Speed (km/h)').listen().disable()
    motion.add(car,'rpm').name('Engine RPM').listen().disable()
    motion.add(car,'surface').name('Surface').listen().disable()
    motion.add(car,'lateralSlip').name('Peak lateral slip').decimals(2).listen().disable()
    motion.add(car,'driveGrip').name('Delivered drive fraction').decimals(2).listen().disable()
    motion.add(car,'hillAssist').name('Hill hold activity').decimals(2).listen().disable()
    motion.add(performanceStats,'fps').name('FPS').listen().disable()
    motion.add(performanceStats,'triangles').name('Triangles').listen().disable()
    motion.add(performanceStats,'drawCalls').name('Draw calls').listen().disable()
    gui.onFinishChange(persist)
  }
  function setVisibility(){
    el('#interface').classList.toggle('hud-hidden',hideHUD||rig.mode==='photo')
    el('#photo-controls').hidden=rig.mode!=='photo'
  }
  function open(name:string){
    hud.open(name)
    if(name==='map'){hud.journal();map.center()}
    if(name==='garage')hud.garage(car.setup)
    if(name==='trails')hud.trails()
  }
  function capture(){
    if(rig.mode!=='photo')return
    const visible=landmarks.filter(l=>{
      const projected=new T.Vector3(l.x,l.y+1,l.z).project(rig.camera)
      return Math.abs(projected.x)<.88&&Math.abs(projected.y)<.88&&projected.z>-1&&projected.z<1&&
        rig.camera.position.distanceTo(new T.Vector3(l.x,l.y,l.z))<145
    })
    for(const l of visible)if(!progress.photos.includes(l.id))progress.photos.push(l.id)
    persist()
    renderer.render(scene,rig.camera)
    renderer.domElement.toBlob(blob=>{
      if(!blob)return
      const url=URL.createObjectURL(blob),a=document.createElement('a')
      a.href=url;a.download='stillridge-'+Date.now()+'.png';a.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    })
    hud.toast(visible.length?'Photographed '+visible[0].name:'Photo captured')
  }
  let radioSource:'built-in'|'local'='built-in'
  const localRadio=new LocalRadio(el<HTMLAudioElement>('#mp3-player'),syncSound,message=>hud.toast(message))
  const mp3Files=el<HTMLInputElement>('#mp3-files')
  const mp3Track=el<HTMLSelectElement>('#mp3-track')
  mp3Files.addEventListener('change',()=>{
    if(mp3Files.files?.length&&localRadio.add(mp3Files.files)){
      useLocalRadio()
      mp3Track.replaceChildren(...localRadio.tracks.map((file,index)=>
        new Option(file.name.replace(/\.mp3$/i,''),String(index))))
      el('#mp3-list').hidden=el('#mp3-player').hidden=false
      syncSound()
    }
    mp3Files.value=''
  })
  mp3Track.addEventListener('change',()=>{
    useLocalRadio()
    localRadio.select(Number(mp3Track.value))
    syncSound()
  })
  el('#mp3-player').addEventListener('play',()=>{
    useLocalRadio();syncSound()
  })
  function useLocalRadio(){
    radioSource='local'
    if(audio.radio?.playing)audio.radio.toggle()
  }
  function showLocalRadio(visible:boolean){
    el('#local-radio').hidden=!visible
    el('[data-action=mp3-menu]').setAttribute('aria-expanded',String(visible))
  }
  function syncSound(){
    const button=el('[data-action=sound]')
    const audible=audio.enabled||(localRadio.playing&&!localRadio.muted)
    button.innerHTML=icon(audible?'sound':'mute')+'<span>Sound</span>'
    button.classList.toggle('active',audible)
    const local=radioSource==='local'&&localRadio.tracks.length>0
    const playing=local?localRadio.playing:!!audio.radio?.playing
    const radio=el('[data-action=radio]')
    radio.setAttribute('aria-pressed',String(playing))
    const label=local?localRadio.title:playing?(audio.enabled?audio.radio!.title:'Radio muted'):'Radio'
    el('[data-action=radio] span').textContent=label
    radio.title=local?label:'Toggle car radio'
    el('#radio-next').hidden=!playing&&!local
    if(local)mp3Track.value=String(localRadio.current)
  }
  function action(name:string){
    if(name==='escape'||name==='close'){
      if(hud.screen)open('')
      else if(rig.mode==='photo')action('photo')
      else if(rig.mode==='free')action('free')
      else if(debug)action('debug')
      return
    }
    if(name==='help'||name==='map'||name==='garage'||name==='trails'){
      if(rig.mode==='photo')action('photo')
      open(hud.screen===name?'':name);return
    }
    if(name==='leave-trial'){
      progress.trial=null;persist();open('');hud.toast('Challenge left');return
    }
    if(name.startsWith('trial-')){
      const trial=trials.find(t=>t.id===name.slice(6))
      if(!trial)return
      if(activeTrial(progress.trial)?.trial.id===trial.id){open('');return}
      const [[x,z],[tx,tz]]=trial.gates
      const length=Math.hypot(tx-x,tz-z)
      const sx=x-(tx-x)*12/length,sz=z-(tz-z)*12/length
      const yaw=Math.atan2(x-tx,z-tz)
      terrain.update(sx,sz,true)
      car.stage(sx,sz,yaw);car.render(1);tireMarks.reset()
      car.low=trial.id==='quarry'
      progress.position={x:sx,z:sz,yaw}
      progress.trial={id:trial.id,next:0}
      persist();open('');rig.set('chase');setVisibility()
      hud.toast(trial.name+' · Follow the amber flags')
      return
    }
    if(name==='camp'){
      if(car.speed>3){hud.toast('Park before setting up camp');return}
      open(hud.screen==='camp'?'':'camp');return
    }
    if(name==='zoom-in'||name==='zoom-out'){map.zoom(name==='zoom-in'?-1:1);return}
    if(name==='center'){map.center();return}
    if(name==='clear-marker'){progress.marker=null;map.draw();persist();return}
    if(name.startsWith('rig-')){changeSetup('rig',Number(name.slice(4)));return}
    if(name.startsWith('paint-')){changeSetup('paint',paints[Number(name.slice(6))]);return}
    const times:Record<string,number>={dawn:6.45,day:12,golden:16.55,dusk:17.55,night:1}
    if(name in times){progress.time=times[name];persist();open('');return}
    if(name==='fire'){
      const p=car.body.translation()
      if(height(p.x+3,p.z)<WATER){hud.toast('Find dry ground to set camp');return}
      if(camp){camp.group.removeFromParent();camp.flame.geometry.dispose();(camp.flame.material as T.Material).dispose();camp.light.dispose()}
      camp=objects.camp(p.x+3,p.z);open('');hud.toast('Campfire lit');return
    }
    if(name==='capture'){capture();return}
    if(name==='photo'){
      showLocalRadio(false)
      open('')
      if(rig.mode==='photo')rig.set(photoReturn)
      else {photoReturn=rig.mode;rig.set('photo')}
      setVisibility();return
    }
    if(name==='free'){rig.set(rig.mode==='free'?'chase':'free');setVisibility();hud.toast(rig.mode==='free'?'Free camera · Drag to look · Q/E altitude':'Chase camera');return}
    if(name==='hud'){hideHUD=!hideHUD;setVisibility();return}
    if(name==='debug'){
      debug=!debug
      if(debug)buildDebug()
      else {gui?.destroy();gui=undefined}
      return
    }
    if(name==='mp3-menu'){showLocalRadio(el('#local-radio').hidden);return}
    if(name==='mp3-close'){showLocalRadio(false);return}
    if(name==='radio-built-in'){
      localRadio.pause();radioSource='built-in';showLocalRadio(false)
      if(audio.radio?.playing&&audio.enabled)syncSound()
      else audio.toggleRadio().then(syncSound).catch(()=>hud.toast('Audio is unavailable on this device'))
      return
    }
    if(name==='radio-next'){
      if(radioSource==='local')localRadio.skip()
      else audio.radio?.skip()
      syncSound();return
    }
    if(name==='radio'&&radioSource==='local'){
      if(localRadio.playing)localRadio.pause()
      else {localRadio.muted=false;void localRadio.play()}
      syncSound();return
    }
    if(name==='sound'&&!audio.enabled&&localRadio.playing&&!localRadio.muted){
      localRadio.muted=true;syncSound();return
    }
    if(name==='radio'||name==='sound'){
      const toggle=name==='radio'?audio.toggleRadio():audio.toggle()
      toggle.then(()=>{
        if(name==='sound')localRadio.muted=!audio.enabled
        syncSound()
      }).catch(()=>hud.toast('Audio is unavailable on this device'))
      return
    }
    if(hud.screen)return
    if(name==='camera'){
      rig.set(rig.mode==='cockpit'?'chase':'cockpit')
      hud.toast(rig.mode==='cockpit'?'Cockpit view':'Chase camera')
    }
    if(name==='low'){car.low=!car.low;hud.toast(car.low?'Low range engaged':'High range engaged')}
    if(name==='recover'&&car.recover()){tireMarks.reset();hud.toast('Vehicle recovered')}
    if(name==='light'){forceHeadlights=!forceHeadlights;hud.toast(forceHeadlights?'Headlights on':'Headlights set to automatic')}
  }
  el('#app').addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLElement>('[data-action]')
    if(button&&!button.dataset.hold)action(button.dataset.action!)
  })
  el('#modal').addEventListener('pointerdown',event=>{if(event.target===el('#modal'))open('')})
  el('#garage').addEventListener('change',event=>{
    const field=event.target as HTMLInputElement|HTMLSelectElement
    if(!field.name)return
    const value=field instanceof HTMLInputElement && field.type==='checkbox'?field.checked
      :field instanceof HTMLInputElement && field.type==='range'?Number(field.value):field.value
    changeSetup(field.name as keyof Setup,value)
  })
  window.addEventListener('pagehide',persist)

  function frame(now:number){
    const elapsed=(now-last)/1000,delta=Math.min(.067,elapsed);last=now
    statsTime+=elapsed;statsFrames++
    const controls=input.read()
    const driving=!hud.screen&&(rig.mode==='chase'||rig.mode==='cockpit')
    const position=car.body.translation()
    const viewCenter=rig.mode==='free'||rig.mode==='photo'?rig.camera.position:position
    terrain.update(viewCenter.x,viewCenter.z)
    if(driving){
      accumulator+=delta
      while(accumulator>=STEP){
        car.step(controls,STEP)
        world.step();accumulator-=STEP
        const airborne=!car.controller.wheelIsInContact(0)&&!car.controller.wheelIsInContact(1)&&!car.controller.wheelIsInContact(2)&&!car.controller.wheelIsInContact(3)
        if(airborne)impactVelocity=Math.min(impactVelocity,car.body.linvel().y)
        if(wasAirborne&&!airborne){
          if(impactVelocity<-5.5)particles.emit(car.model.position,car.surface,car.speed,STEP,true)
          impactVelocity=0
        }
        wasAirborne=airborne
      }
      car.render(accumulator/STEP)
      particles.emit(car.model.position,car.surface,car.speed,delta)
      if(!sceneOptions.pauseSun&&car.speed>1.8)progress.time=(progress.time+delta*.0038)%24
    }else {accumulator=0;car.render(1)}
    car.setCockpit(rig.mode==='cockpit')
    rig.update(car,hud.screen?{throttle:0,steer:0,brake:false,vertical:0}:controls,delta,golden)
    grassTracks.update(car.model.position.x,car.model.position.z,car.yaw(),delta,driving,sceneOptions.grassRecovery)
    meadowMotion(car.model.position,terrain.meadow.reach,sceneOptions.wind,sceneOptions.grassHeight,grassTracks.texture)
    foliageSightline(car.model.position,rig.mode==='chase',rig.tuning.foliageClearance)
    particles.update(delta,rig.camera.quaternion)
    const seconds=now*.001
    tireMarks.update(car,seconds,driving)
    trialMarkers.update(progress.trial,rig.mode!=='photo',seconds)
    updateLandscapeTime(seconds,progress.time)
    const light=lighting.update(progress.time,rig.camera.position,car.model.position,seconds)
    golden=light.golden
    renderer.toneMappingExposure=light.exposure
    terrainAtmosphere((preset.chunks-.28)*128,lighting.tuning.valleyHaze)
    el('#app').style.setProperty('--vignette',String(lighting.tuning.vignette))
    skyLife.update(seconds,viewCenter.x,viewCenter.z,!light.headlights)
    shadowClock+=delta
    if(shadowClock>preset.shadowRefresh&&(light.shadow||car.speed>1||shadowClock>.5)){
      renderer.shadowMap.needsUpdate=true;shadowClock=0
    }
    car.setLighting(forceHeadlights||light.headlights?lighting.tuning.headlamps:0,
      lighting.tuning.headlightGlow*(1-light.daylight*.7),lighting.tuning.rim*(1-light.daylight*.77))
    objects.update(viewCenter.x,viewCenter.z)
    if(camp){const flicker=Math.sin(now*.015)*.12;camp.flame.scale.y=1.55+flicker;camp.light.intensity=21+flicker*15}
    const p=car.body.translation()
    marker.visible=!!progress.marker&&rig.mode!=='photo'
    if(progress.marker){
      const [x,z]=progress.marker
      marker.position.set(x,height(x,z)+4+Math.sin(now*.002)*.33,z);marker.rotation.y=now*.00075
      marker.visible &&= marker.position.distanceTo(rig.camera.position)<780
    }
    telemetry+=delta;saveClock+=delta
    if(telemetry>=.10){
      telemetry=0;progress.position={x:p.x,z:p.z,yaw:car.yaw()}
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        const key=explore(p.x+dx*83,p.z+dz*83)
        if(!visited.has(key)){visited.add(key);progress.seen.push(key)}
      }
      for(const landmark of landmarks)if(!progress.found.includes(landmark.id)&&Math.hypot(p.x-landmark.x,p.z-landmark.z)<24){
        progress.found.push(landmark.id);hud.toast('Discovered · '+landmark.name);persist()
      }
      const trial=driving&&Math.abs(p.y-drivingHeight(p.x,p.z))<3?checkGate(progress.trial,p.x,p.z):null
      if(trial){
        progress.trial=trial.progress
        if(trial.progress)hud.toast(`Gate ${trial.passed} cleared`)
        else{
          if(!progress.completedTrials.includes(trial.trial.id))progress.completedTrials.push(trial.trial.id)
          hud.toast('Trail complete · '+trial.trial.name)
        }
        audio.checkpoint(!trial.progress)
        persist()
      }
      hud.update(car,progress.time);audio.update(car,localRadio.playing&&!localRadio.muted)
      if(radioSource==='built-in'&&audio.radio?.playing&&audio.enabled&&el('[data-action=radio] span').textContent!==audio.radio.title)syncSound()
    }
    if(saveClock>=5){saveClock=0;persist()}
    renderer.render(scene,rig.camera)
    if(statsTime>.75){
      performanceStats.fps=Math.round(statsFrames/statsTime)
      performanceStats.drawCalls=renderer.info.render.calls
      performanceStats.triangles=renderer.info.render.triangles
      statsTime=statsFrames=0
      slowSamples=performanceStats.fps<53 ? slowSamples+1 : 0
      fastSamples=performanceStats.fps>=59 ? fastSamples+1 : 0
      if(slowSamples>=2 || fastSamples>=10){
        const next=T.MathUtils.clamp(renderRatio+(slowSamples>=2?-.15:.075),minimumRatio,nativeRatio)
        if(Math.abs(renderRatio-next)>.02){
          renderRatio=next
          renderer.setPixelRatio(renderRatio)
        }
        slowSamples=fastSamples=0
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
start().catch(error=>{
  console.error(error)
  el('#app').innerHTML='<div class="startup-error"><h1>Stillridge could not start</h1><p>Check that WebGL is enabled in this browser, then reload.</p></div>'
})
