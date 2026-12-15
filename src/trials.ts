type Gate = readonly [x:number,z:number]
export type Trail = {id:string; name:string; terrain:string; description:string; gates:readonly Gate[]}
export const trials:readonly Trail[]=[
  {id:'juniper',name:'Juniper Traverse',terrain:'Easy · Dirt and timber',
    description:'Follow the old road down to Juniper Wash, then cross the timber bridge.',
    gates:[[-7,-14],[-21,-44],[-31,-76],[-31,-101],[-57,-105],[-84,-105],[-107,-117]]},
  {id:'quarry',name:'Slate Yard',terrain:'Technical · Rock and off-camber dirt',
    description:'Pick a slow line through the old quarry, across staggered ledges and a banked climb.',
    gates:[[28,10],[46,-4],[61,-20],[75,-40],[84,-59],[73,-76],[54,-78]]},
  {id:'ember',name:'Ember Climb',terrain:'Moderate · Gravel switchbacks',
    description:'Climb from the wash to the cabin along the old supply track.',
    gates:[[-22,-161],[8,-173],[38,-200],[63,-217],[92,-196],[121,-173]]},
]
export type TrialProgress={id:string; next:number}
export function activeTrial(progress:TrialProgress|null){
  const trial=trials.find(t=>t.id===progress?.id)
  if(!progress||!trial||!Number.isInteger(progress.next)||progress.next<0||progress.next>=trial.gates.length)return null
  return {trial,next:progress.next,gate:trial.gates[progress.next]}
}
export const gateRadius=8

export function checkGate(progress:TrialProgress|null,x:number,z:number){
  const active=activeTrial(progress)
  if(!active||Math.hypot(x-active.gate[0],z-active.gate[1])>gateRadius)return null
  const next=active.next+1
  return {trial:active.trial,passed:next,progress:next<active.trial.gates.length?{id:active.trial.id,next}:null}
}
