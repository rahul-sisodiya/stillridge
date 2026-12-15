import type {Vehicle} from './vehicle'
import {CarRadio} from './radio'
export class Soundscape{
  enabled=false
  radio?:CarRadio
  private ctx?:AudioContext
  private main?:GainNode
  private engine?:OscillatorNode
  private harmonics?:OscillatorNode
  private engineGain?:GainNode
  private roughness?:BiquadFilterNode
  private tireGain?:GainNode
  private windGain?:GainNode
  private chord:OscillatorNode[]=[]
  private padGain?:GainNode
  private nextChord=0
  private chordIndex=0
  private start(){
    const ctx=new AudioContext();this.ctx=ctx
    const main=ctx.createGain();main.gain.value=0;main.connect(ctx.destination);this.main=main
    this.radio=new CarRadio(ctx,main)
    const engineGain=ctx.createGain();engineGain.gain.value=0;this.engineGain=engineGain
    const low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=580
    engineGain.connect(low).connect(main)
    this.engine=ctx.createOscillator();this.engine.type='sawtooth';this.engine.connect(engineGain);this.engine.start()
    this.harmonics=ctx.createOscillator();this.harmonics.type='triangle';this.harmonics.connect(engineGain);this.harmonics.start()
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true
    this.roughness=ctx.createBiquadFilter();this.roughness.type='bandpass';this.roughness.Q.value=.7
    this.tireGain=ctx.createGain();this.tireGain.gain.value=0;noise.connect(this.roughness).connect(this.tireGain).connect(main)
    const wind=ctx.createBiquadFilter();wind.type='lowpass';wind.frequency.value=320
    this.windGain=ctx.createGain();this.windGain.gain.value=0;noise.connect(wind).connect(this.windGain).connect(main);noise.start()
    this.padGain=ctx.createGain();this.padGain.gain.value=0;this.padGain.connect(main)
    for(let i=0;i<4;i++){
      const osc=ctx.createOscillator();osc.type=i===0?'sine':'triangle';osc.detune.value=(i-2)*3
      osc.connect(this.padGain);osc.start();this.chord.push(osc)
    }
  }
  async toggle(){
    if(!this.ctx)this.start()
    if(this.ctx!.state==='suspended')await this.ctx!.resume()
    this.enabled=!this.enabled
    this.main!.gain.setTargetAtTime(this.enabled?.53:0,this.ctx!.currentTime,.17)
    return this.enabled
  }
  async toggleRadio(){
    if(!this.enabled){
      await this.toggle()
      if(this.radio?.playing)return
    }
    this.radio?.toggle()
  }
  checkpoint(complete:boolean){
    if(!this.enabled||!this.ctx||!this.main)return
    const ctx=this.ctx, t=ctx.currentTime
    const tones=complete?[392,493.9,587.3]:[440]
    for(let i=0;i<tones.length;i++){
      const start=t+i*.085, osc=ctx.createOscillator(), gain=ctx.createGain()
      osc.type='sine';osc.frequency.value=tones[i];osc.connect(gain).connect(this.main)
      gain.gain.setValueAtTime(.001,start)
      gain.gain.exponentialRampToValueAtTime(.077,start+.024)
      gain.gain.exponentialRampToValueAtTime(.001,start+.27)
      osc.start(start);osc.stop(start+.3)
    }
  }
  update(car:Vehicle,localMusic=false){
    if(!this.enabled||!this.ctx)return
    const t=this.ctx.currentTime
    this.radio?.update()
    this.engine!.frequency.setTargetAtTime(21+car.rpm/38,t,.075)
    this.harmonics!.frequency.setTargetAtTime(36+car.rpm/22,t,.075)
    this.engineGain!.gain.setTargetAtTime(.028+car.load*.055,t,.1)
    const frequencies={grass:430,dirt:650,sand:315,mud:240,rock:930,snow:370,water:1480,wood:580}
    this.roughness!.frequency.setTargetAtTime(frequencies[car.surface],t,.15)
    this.tireGain!.gain.setTargetAtTime(Math.min(.16,car.speed*.0022)*(car.surface==='water'?1.7:1),t,.14)
    this.windGain!.gain.setTargetAtTime(.052+Math.min(.12,car.speed*.0014),t,.21)
    if(this.radio?.playing||localMusic){
      this.padGain!.gain.cancelScheduledValues(t)
      this.padGain!.gain.setTargetAtTime(0,t,.14)
      this.nextChord=t
    }else if(t>=this.nextChord){
      const chords=[[45,52,59,60],[41,48,55,57],[48,55,62,64],[43,50,57,59]]
      const chord=chords[this.chordIndex++%chords.length]
      this.chord.forEach((o,i)=>o.frequency.setTargetAtTime(440*2**((chord[i]-69)/12),t,.55))
      this.padGain!.gain.cancelScheduledValues(t);this.padGain!.gain.setTargetAtTime(.023,t,1.3)
      this.padGain!.gain.setTargetAtTime(.006,t+5.5,1.5);this.nextChord=t+8
    }
  }
}
