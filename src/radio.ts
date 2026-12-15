const songs=[
  {title:'West of Willow Creek',bpm:108,acoustic:'country',
    chords:[[43,50,55,59,62],[48,55,60,64,67],[45,52,57,60,64],[50,57,60,66,69]],
    lead:[-1,71,74,79,76,74,71,-1,72,76,79,84,79,76,74,-1,72,69,72,76,79,76,72,69,74,-1,76,78,81,78,74,-1]},
  {title:'Letters from the Lookout',bpm:81,acoustic:'ballad',
    chords:[[45,52,57,61,64],[42,49,54,57,61],[38,45,54,57,61],[40,47,56,59,64]],
    lead:[73,-1,-1,69,71,-1,76,-1,73,-1,71,-1,69,66,-1,-1,69,-1,73,-1,78,76,-1,-1,76,-1,71,68,-1,71,73,-1]},
  {title:'Lanterns on the Ridge',bpm:93,acoustic:'waltz',
    chords:[[48,55,60,64,67],[45,52,57,60,64],[41,48,57,60,65],[43,50,55,62,67]],
    lead:[76,79,84,-1,79,76,72,76,81,-1,76,72,77,81,84,-1,81,77,74,79,83,81,79,-1]},

  {title:'Juniper AM',bpm:94,chords:[[45,52,55,60],[41,48,52,57],[48,55,59,64],[43,50,55,62]],
    lead:[72,76,79,76,72,69,72,-1,69,72,76,72,69,67,64,-1,76,79,83,79,76,74,72,-1,74,71,67,71,74,76,74,-1]},
  {title:'Peach Highway',bpm:114,chords:[[50,57,62,65],[46,53,57,62],[53,60,65,69],[48,55,60,64]],
    lead:[74,-1,77,81,77,74,72,-1,74,77,-1,79,77,74,70,-1,72,-1,77,81,84,81,77,-1,76,79,76,-1,72,74,76,-1]},
  {title:'After the Wash',bpm:78,chords:[[47,54,57,62],[43,50,54,59],[50,57,61,66],[45,52,57,61]],
    lead:[71,-1,74,-1,78,76,74,-1,71,-1,74,79,-1,78,74,-1,73,74,78,-1,81,78,76,-1,73,-1,76,81,-1,78,76,-1]},
] as const

export class CarRadio{
  playing=false
  private index=0
  private beat=0
  private next=0
  private channel?:GainNode
  private output:GainNode
  private guitar:PeriodicWave
  constructor(private ctx:AudioContext,destination:AudioNode){
    this.guitar=ctx.createPeriodicWave(new Float32Array(10),
      Float32Array.of(0,1,.53,.27,.22,.12,.081,.067,.031,.023))
    this.output=ctx.createGain()
    this.output.gain.value=.73
    this.output.connect(destination)
  }
  get title(){return songs[this.index].title}
  toggle(){
    this.playing=!this.playing
    if(this.playing)this.restart()
    else this.fade()
  }
  skip(){
    this.index=(this.index+1)%songs.length
    if(this.playing)this.restart()
  }
  private fade(){
    const old=this.channel
    if(!old)return
    const time=this.ctx.currentTime
    old.gain.setTargetAtTime(0,time,.035)
    window.setTimeout(()=>old.disconnect(),350)
    this.channel=undefined
  }
  private restart(){
    this.fade()
    this.channel=this.ctx.createGain()
    this.channel.gain.setValueAtTime(0,this.ctx.currentTime)
    this.channel.gain.setTargetAtTime(1,this.ctx.currentTime,.055)
    this.channel.connect(this.output)
    this.beat=0;this.next=this.ctx.currentTime+.04
  }
  update(){
    if(!this.playing||!this.channel)return
    const now=this.ctx.currentTime
    if(this.next<now-.35)this.next=now+.025
    if(this.next>now+.19)return
    const song=songs[this.index]
    const acoustic='acoustic' in song?song.acoustic:null
    const barLength=acoustic==='waltz'?6:8
    if(this.beat===barLength*16){this.skip();return}
    const interval=30/song.bpm
    if(acoustic){
      const step=this.beat%barLength,bar=Math.floor(this.beat/barLength)
      const chord=song.chords[bar%4]
      const time=this.next
      const melody=song.lead[this.beat%song.lead.length]
      const pluck=(midi:number,delay:number,decay:number,gain:number)=>{
        this.note(time+delay,midi,interval*decay,gain,'guitar',.006)
      }
      const bass=acoustic==='waltz'?step===0:step===0||step===4
      if(bass)pluck(step===0?chord[0]:chord[1],0,2.25,acoustic==='country'?.24:.19)
      if(acoustic==='country'&&(step%2===0||step===7)){
        for(let string=1;string<chord.length;string++){
          const index=step===7?chord.length-string:string
          pluck(chord[index],(string-1)*.018,step===7?1.11:2.2,step%4===2?.097:.067)
        }
        if(step%2===0)this.note(time,step%4===0?37:85,.08,step%4===0?.073:.027,'sine',.003,true)
      }else if(acoustic!=='country'&&!bass){
        const pattern=[0,2,3,4,1,3,2,4]
        pluck(chord[pattern[step]],0,3.0,.121)
      }
      if(melody>=0&&bar%8!==0){
        pluck(melody,.018,acoustic==='ballad'?2.8:1.8,.176)
      }
      this.beat++;this.next+=interval
      return
    }
    const step=this.beat%8, bar=Math.floor(this.beat/8), chord=song.chords[bar%4]
    const phrase=this.beat%32, time=this.next
    if(step===0||step===4)this.note(time,chord[step===0?0:1],interval*1.65,.142,'sine')
    if(step===0)for(const [i,note] of chord.slice(1).entries()){
      this.note(time+i*.027,note,interval*7.3,.035,song.bpm===114?'sine':'triangle',.46)
    }
    if(step%2===0)this.note(time,chord[1+(step/2)%3]+12,interval*.73,.039,'triangle')
    const melody=song.lead[phrase]
    if(melody>=0&&bar%8!==0)this.note(time+.013,melody,interval*1.10,.083,song.bpm===78?'sine':'triangle')
    this.note(time,step===0||step===4?35:step%2===0?80:104,.09,step%4===0?.105:.026,'sine',.003,true)
    this.beat++;this.next+=interval
  }
  private note(time:number,midi:number,duration:number,volume:number,type:OscillatorType|'guitar',attack=.014,percussive=false){
    const osc=this.ctx.createOscillator(), envelope=this.ctx.createGain()
    if(type==='guitar')osc.setPeriodicWave(this.guitar)
    else osc.type=type
    const pitch=440*2**((midi-69)/12)
    osc.frequency.setValueAtTime(pitch,time)
    if(percussive)osc.frequency.exponentialRampToValueAtTime(pitch*.43,time+.064)
    envelope.gain.setValueAtTime(.0001,time)
    envelope.gain.exponentialRampToValueAtTime(volume,time+attack)
    envelope.gain.exponentialRampToValueAtTime(.0001,time+duration+attack)
    osc.connect(envelope).connect(this.channel!)
    osc.onended=()=>{osc.disconnect();envelope.disconnect()}
    osc.start(time);osc.stop(time+duration+attack+.015)
  }
}
