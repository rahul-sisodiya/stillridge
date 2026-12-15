import {defaults,paints,rigs,type Setup} from './vehicle'
import {type ViewQuality} from './view-quality'
import {activeTrial,type TrialProgress} from './trials'
export type Progress={setup:Setup,seen:string[],found:string[],photos:string[],position:{x:number,z:number,yaw:number},marker:[number,number]|null,time:number,trial:TrialProgress|null,completedTrials:string[],viewQuality?:ViewQuality}
const key='stillridge-v1'
export function load():Progress{
  const initial:Progress={setup:{...defaults},seen:[],found:[],photos:[],position:{x:0,z:8,yaw:0},marker:null,time:16.55,trial:null,completedTrials:[]}
  try {
    const raw=localStorage.getItem(key)
    if(!raw)return initial
    const data={...initial,...JSON.parse(raw)} as Progress
    data.setup={...defaults,...data.setup}
    if(!activeTrial(data.trial))data.trial=null
    if(!Array.isArray(data.completedTrials))data.completedTrials=[]
    if(!rigs[data.setup.rig])data.setup.rig=0
    if(!paints.includes(data.setup.paint))data.setup.paint=defaults.paint
    return data
  } catch {return initial}
}
export function save(data:Progress){
  try {localStorage.setItem(key,JSON.stringify(data))} catch { /* Driving remains available without storage. */ }
}
