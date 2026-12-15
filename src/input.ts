const shortcuts:Record<string,string>={KeyM:'map',KeyT:'trails',KeyC:'camera',KeyP:'photo',KeyR:'recover',KeyH:'hud',KeyL:'light',KeyF:'free',KeyG:'debug',ShiftLeft:'low',ShiftRight:'low',Escape:'escape',Enter:'capture'}
export class Input{
  private keys=new Set<string>()
  private touch=new Set<string>()
  private buttons=new Set<number>()
  constructor(private action:(s:string)=>void){
    window.addEventListener('keydown',e=>{
      if(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement && e.code==='Space')return
      if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
      this.keys.add(e.code)
      const command=shortcuts[e.code]
      if(command&&!e.repeat)this.action(command)
    })
    window.addEventListener('keyup',e=>this.keys.delete(e.code))
    window.addEventListener('blur',()=>{this.keys.clear();this.touch.clear()})
    document.querySelectorAll<HTMLElement>('[data-hold]').forEach(el=>{
      const name=el.dataset.hold!
      el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);this.touch.add(name);el.classList.add('pressed')})
      const release=()=>{this.touch.delete(name);el.classList.remove('pressed')}
      el.addEventListener('lostpointercapture',release)
      el.addEventListener('pointerup',release)
      el.addEventListener('pointercancel',release)
    })
  }
  private pressed(...codes:string[]){return codes.some(code=>this.keys.has(code)||this.touch.has(code))}
  read(){
    const gamepad=Array.from(navigator.getGamepads?.()??[]).find(Boolean)
    const button=(i:number)=>gamepad?.buttons[i]?.value??0
    for(const [i,command] of [[3,'recover'],[2,'camera'],[4,'low'],[9,'map']] as const){
      if(button(i)>.5){
        if(!this.buttons.has(i))this.action(command)
        this.buttons.add(i)
      }else this.buttons.delete(i)
    }
    const axis=(value:number,deadZone:number)=>Math.sign(value)*Math.max(0,(Math.abs(value)-deadZone)/(1-deadZone))
    const stick=axis(gamepad?.axes[0]??0,.14)
    const steer=stick*Math.abs(stick)**.32
    const forward=this.pressed('KeyW','ArrowUp','up')
    const reverse=this.pressed('KeyS','ArrowDown','down')
    return {
      throttle:forward||reverse?Number(forward)-Number(reverse):axis(button(7),.04)-axis(button(6),.04),
      steer:(Number(this.pressed('KeyD','ArrowRight','right'))-Number(this.pressed('KeyA','ArrowLeft','left'))) || steer,
      brake:this.pressed('Space','brake')||button(0)>.5,
      vertical:Number(this.pressed('KeyE'))-Number(this.pressed('KeyQ')),
    }
  }
}
