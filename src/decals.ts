import * as T from 'three'

export function paintedSign(width:number,height:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx)return null
  draw(ctx)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}
