import {paints,rigs,type Setup, type Vehicle} from './vehicle'
import {landmarks} from './world-objects'
import type {Progress} from './save'
import {activeTrial,trials} from './trials'

const paths:Record<string,string>={
  logo:'<path d="m2 19 7-12 3 5 3-7 7 14H2Z"/><path d="m7 11 3 2 2-1m3-3 3 3"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  trails:'<path d="M5 21V4m0 1c5-6 9 4 14 0v9c-5 4-9-6-14 0"/>',
  garage:'<path d="m3 9 9-6 9 6v12H3z"/><path d="M7 21V11h10v10m-10-6h10m-10 3h10"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3"/>',
  radio:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m5 7 12-4M6 11h7m-7 4h7"/><circle cx="17" cy="14" r="1.5"/>',
  sound:'<path d="M3 9v6h4l5 4V5L7 9H3m12 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  mute:'<path d="M3 9v6h4l5 4V5L7 9H3m12 0 6 6m0-6-6 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-1 .5-1 1.1-1 2.2m0 2.9v.1"/>',
  recover:'<path d="M4 11a8 8 0 1 1 2 6m-2-1v-5h5"/>',
  camp:'<path d="M12 3c2 5 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 3-5 0 3 2 3 2 3 2-3 2-6 1-9Zm-6 18h12"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  moon:'<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>',
  light:'<path d="M12 6h3a6 6 0 0 1 0 12h-3zm-3 1-6 2m6 3H3m6 5-6-2"/>',
  up:'<path d="m5 15 7-7 7 7"/>',
  down:'<path d="m5 9 7 7 7-7"/>',
  left:'<path d="m15 5-7 7 7 7"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
}
export const icon=(name:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
const button=(action:string,label:string,glyph:string,extra='')=>`<button type="button" data-action="${action}" aria-label="${label}" ${extra}>${icon(glyph)}<span>${label}</span></button>`
const directions=['N','NE','E','SE','S','SW','W','NW']
const controls=[
 ['Accelerate / reverse','W / S or ↑ / ↓'],['Steer','A / D or ← / →'],['Handbrake','Space'],['Low range','Shift'],['Recover upright','R'],
 ['Chase / cockpit','C'],['Field map','M'],['Trail challenges','T'],['Photo mode','P'],['Free camera','F'],['Headlights','L'],['Toggle HUD','H'],['Physics tuning','G'],
 ['Gamepad drive','Triggers + left stick'],['Gamepad recovery','Y / Triangle'],
]
export function mount(root:HTMLElement){
  root.innerHTML=`
    <div id="viewport"></div><div class="vignette"></div>
    <div id="interface">
      <header class="top">
        <div class="brand"><div class="brand-mark">${icon('logo')}</div><div><strong>STILLRIDGE</strong><small>OFF-ROAD EXPLORATION</small></div></div>
        <nav aria-label="Expedition tools">
          ${button('map','Map','map')}${button('trails','Trails','trails')}${button('garage','Garage','garage')}${button('photo','Photo','camera')}
          <i></i>${button('sound','Sound','mute','class="icon-only" title="Toggle audio"')}${button('help','Controls','help','class="icon-only" title="Controls"')}
        </nav>
      </header>
      <div class="compass" aria-label="Compass"><div class="compass-scale"><span id="headingLeft">NW</span><i></i><span id="heading">N</span><i></i><span id="headingRight">NE</span></div><div class="compass-point"></div><div id="bearing">000°</div></div>
      <section class="objective" aria-live="polite">
        <div class="eyebrow"><span></span><b id="objective-kicker">FIELD JOURNAL</b></div><h1 id="objective-title">Juniper Lookout</h1>
        <div class="objective-detail" id="objective-detail">${icon('pin')}<span>Nearby landmark</span></div>
        <div class="objective-counter" id="discovery-count">0 / 10 DISCOVERED</div>
      </section>
      <div class="bottom">
        <section class="location">
          <div class="location-tag"><span></span><div><div class="eyebrow">YOU ARE IN</div><h2 id="region">Juniper Basin</h2></div></div>
          <div id="conditions">${icon('sun')}<span>17:24</span><b>·</b><span>Dirt track</span></div>
        </section>
        <aside id="local-radio" aria-labelledby="local-radio-title" hidden>
          <header><h2 id="local-radio-title">Local MP3s</h2>${button('mp3-close','Close local playlist','close','class="icon-only"')}</header>
          <label class="mp3-picker">Add MP3 files <input id="mp3-files" type="file" accept=".mp3,audio/mpeg" multiple></label>
          <label id="mp3-list" hidden>Track <select id="mp3-track"></select></label>
          <audio id="mp3-player" controls preload="metadata" hidden></audio>
          <button data-action="radio-built-in" type="button">Switch to built-in radio</button>
        </aside>
        <div class="car-radio">
          ${button('radio','Radio','radio','aria-pressed="false" title="Toggle car radio"')}
          <button data-action="mp3-menu" aria-controls="local-radio" aria-expanded="false">Local MP3s</button>
          <button data-action="radio-next" id="radio-next" title="Next song" aria-label="Next radio song" hidden>${icon('right')}</button>
        </div>
        <div class="drive-panel" aria-label="Vehicle instruments">
          <div class="speed"><strong id="speed">00</strong><small>KM/H</small></div>
          <div class="instrument-divider"></div>
          <div class="gear"><small>GEAR</small><strong id="gear">N</strong></div>
          <div class="drive-mode"><span id="drive">4WD</span><button id="range" data-action="low" title="Toggle low range">HIGH</button></div>
          <div class="rpm" id="rpm"></div>
        </div>
        <div class="quick">
          ${button('light','Headlights','light','class="icon-only" title="Headlights · L"')}
          ${button('recover','Recover','recover','title="Recover · R"')}
          ${button('camp','Camp','camp','title="Camp"')}
        </div>
      </div>
      <footer><span>W A S D <b> Drive</b></span><span>SPACE <b> Handbrake</b></span><span>SHIFT <b> Low range</b></span><span>C <b> View</b></span></footer>
      <div class="touch" aria-label="Touch driving controls"><div>${button('left','Left','left','data-hold="left"')}${button('right','Right','right','data-hold="right"')}</div><div>${button('brake','Brake','recover','data-hold="brake"')}${button('down','Reverse','down','data-hold="down"')}${button('up','Accelerate','up','data-hold="up"')}</div></div>
    </div>
    <div id="toast" role="status"></div>
    <div id="photo-controls" hidden><span>PHOTO MODE</span><small>WASD to move · Drag to look · Q/E altitude · Scroll to zoom</small><button data-action="capture">${icon('camera')} Capture</button><button data-action="photo">Exit</button></div>
    <div class="modal-backdrop" id="modal" hidden><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-title"><div><div class="eyebrow">STILLRIDGE</div><h2 id="modal-title"></h2></div>${button('close','Close','close','class="icon-only"')}</div>
      <section data-screen="map" hidden><div class="map-grid"><div class="map-wrap"><canvas id="map" aria-label="Exploration map"></canvas><div class="map-tools"><button data-action="zoom-in" aria-label="Zoom in">+</button><button data-action="zoom-out" aria-label="Zoom out">−</button><button data-action="center" aria-label="Center on vehicle">⌖</button></div></div><aside class="journal"><div class="eyebrow">DISCOVERIES</div><div id="entries"></div><button data-action="clear-marker">Clear marker</button></aside></div><p>Drag to pan. Tap or click to place a marker.</p></section>
      <section data-screen="trails" hidden><div id="trail-list"></div></section>
      <section data-screen="garage" hidden><div id="garage"></div></section>
      <section data-screen="help" hidden><label class="view-quality">Graphics quality <select id="view-quality"><option>Low</option><option>Medium</option><option>High</option></select></label><dl class="controls">${controls.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>
      <section data-screen="camp" hidden><p>Park here and choose the time of day.</p><div class="camp-options"><button data-action="dawn">Dawn</button><button data-action="day">Midday</button><button data-action="golden">Golden hour</button><button data-action="dusk">Dusk</button><button data-action="night">Night</button></div><button class="primary" data-action="fire">Set campfire</button></section>
    </section></div>`
}
export const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const labels={grass:'Grass',dirt:'Dirt track',sand:'Sand',mud:'Mud',rock:'Rock',snow:'Snow',water:'Shallow water',wood:'Timber bridge'}
export class HUD{
  private toastTimer=0
  private data=new Map<string,string>()
  screen=''
  constructor(private progress:Progress){}
  value(id:string,value:string){
    if(this.data.get(id)===value)return
    el('#'+id).textContent=value;this.data.set(id,value)
  }
  toast(message:string){
    const toast=el('#toast');toast.textContent=message;toast.classList.add('visible')
    clearTimeout(this.toastTimer);this.toastTimer=window.setTimeout(()=>toast.classList.remove('visible'),3400)
  }
  update(car:Vehicle,time:number){
    const heading=(360-car.yaw()*180/Math.PI)%360
    const cardinal=Math.round(heading/45)%8
    const p=this.progress.position
    this.value('heading',directions[cardinal]);this.value('headingLeft',directions[(cardinal+7)%8]);this.value('headingRight',directions[(cardinal+1)%8])
    this.value('bearing',String(Math.round(heading)%360).padStart(3,'0')+'°')
    this.value('speed',String(Math.round(car.speed)).padStart(2,'0'));this.value('gear',car.gear)
    this.value('drive',car.setup.drive);this.value('range',car.low?'LOW':'HIGH')
    el('#range').classList.toggle('active',car.low)
    el('#rpm').style.setProperty('--rpm',Math.min(100,car.rpm/5050*100)+'%')
    const minutes=Math.floor(time*60)
    const timeLabel=`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`
    const conditions=timeLabel+'|'+car.surface
    if(this.data.get('conditions')!==conditions){
      el('#conditions').innerHTML=icon(time<6||time>19?'moon':'sun')+`<span>${timeLabel}</span><b>·</b><span>${labels[car.surface]}</span>`
      this.data.set('conditions',conditions)
    }
    this.value('region',car.surface==='snow'?'Frostback Peaks':car.surface==='sand'?'Sable Flats':car.surface==='rock'?'Slate Highlands':p.x>190 && p.x<465?'Glasswater Valley':Math.hypot(p.x,p.z)<630?'Juniper Basin':'The Backcountry')
    const route=activeTrial(this.progress.trial)
    const target=landmarks.find(l=>!this.progress.found.includes(l.id))
    const marker=route?.gate??this.progress.marker
    this.value('objective-kicker',route?'TRAIL CHALLENGE':'FIELD JOURNAL')
    this.value('objective-title',route?.trial.name??(marker?'Placed pin':target?.name??'All landmarks found'))
    const distance=marker?Math.hypot(p.x-marker[0],p.z-marker[1]):target?Math.hypot(p.x-target.x,p.z-target.z):0
    const compass=marker?directions[(Math.round(Math.atan2(marker[0]-p.x,p.z-marker[1])*4/Math.PI)+8)%8]:''
    const distanceLabel=(distance>=1000?(distance/1000).toFixed(1)+' km':Math.round(distance)+' m')
    el('#objective-detail span').textContent=route?`Gate ${route.next+1} · ${distanceLabel} ${compass}`
      :distance===0?'Explore at your own pace':distanceLabel+' away'
    this.value('discovery-count',route?`${route.next} / ${route.trial.gates.length} GATES CLEARED`:this.progress.found.length+' / '+landmarks.length+' DISCOVERED')
  }
  open(name:string){
    this.screen=name
    el('#modal').hidden=!name
    document.querySelectorAll<HTMLElement>('[data-screen]').forEach(e=>e.hidden=e.dataset.screen!==name)
    if(name)el('#modal-title').textContent=({map:'Field map',trails:'Trail challenges',garage:'Garage',help:'Controls',camp:'Camp'} as Record<string,string>)[name]
  }
  journal(){
    el('#entries').innerHTML=landmarks.map(l=>this.progress.found.includes(l.id)
      ?`<div class="entry"><strong>${l.name}</strong><small>${l.kind}${this.progress.photos.includes(l.id)?' · Photographed':''}</small></div>`
      :'<div class="entry unknown">Undiscovered</div>').join('')
  }
  trails(){
    const route=activeTrial(this.progress.trial)
    const completed=this.progress.completedTrials
    el('#trail-list').innerHTML=`
      <div class="trail-grid">${trials.map(trial=>{
        const current=route?.trial.id===trial.id
        const done=completed.includes(trial.id)
        return `<article class="trail-card">
          <div class="trail-card-head">${icon('trails')}<span>${trial.terrain}</span></div>
          <h3>${trial.name}</h3><p>${trial.description}</p>
          <small>${current?`${route.next} / ${trial.gates.length} gates cleared`:done?'Completed':trial.gates.length+' gates'}</small>
          <button class="primary" data-action="trial-${trial.id}">${current?'Resume trail':done?'Drive again':'Stage at start'}</button>
        </article>`
      }).join('')}</div>
      ${route?'<button class="leave-trail" data-action="leave-trial">Leave current challenge</button>':''}
    `
  }
  garage(setup:Setup){
    const rig=rigs[setup.rig]
    const options=(values:string[],value:string)=>values.map(v=>`<option ${v===value?'selected':''}>${v}</option>`).join('')
    el('#garage').innerHTML=`
      <div class="rigs">${rigs.map((r,i)=>`<button class="${i===setup.rig?'selected':''}" data-action="rig-${i}"><strong>${r.name}</strong><small>${r.kind}</small></button>`).join('')}</div>
      <div class="rig-stats"><span>${rig.mass} kg</span><span>${rig.torque} Nm</span><span>${rig.wheelbase.toFixed(2)} m wheelbase</span><span>${(rig.gearing*setup.gearing).toFixed(2)}:1 final drive</span></div>
      <div class="garage-fields">
        <label>Drive mode<select name="drive">${options(['4WD','FWD','RWD'],setup.drive)}</select></label>
        <label>Tires<select name="tire">${options(['Road','All-terrain','Mud'],setup.tire)}</select></label>
        <label>Suspension height <output>${setup.height.toFixed(2)} m</output><input type="range" name="height" min=".22" max=".55" step=".01" value="${setup.height}"></label>
        <label>Spring stiffness <output>${setup.stiffness}</output><input type="range" name="stiffness" min="14" max="44" step="1" value="${setup.stiffness}"></label>
        <label>Gear multiplier <output>${setup.gearing.toFixed(2)}×</output><input type="range" name="gearing" min=".72" max="1.38" step=".02" value="${setup.gearing}"></label>
        <div class="checks">${([['differential','Lock differential'],['rack','Roof rack'],['assist','Steering assist']] as const).map(([key,title])=>`<label><input name="${key}" type="checkbox" ${setup[key]?'checked':''}>${title}</label>`).join('')}</div>
      </div>
      <div class="paint"><span>Paint</span>${paints.map((p,i)=>`<button data-action="paint-${i}" title="${['Ochre','Juniper','Chalk','Clay','Slate'][i]}" aria-label="${['Ochre','Juniper','Chalk','Clay','Slate'][i]} paint" aria-pressed="${p===setup.paint}" style="--paint:${p}"></button>`).join('')}</div>`
  }
}
