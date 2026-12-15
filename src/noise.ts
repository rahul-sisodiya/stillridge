// Two-dimensional simplex gradient noise with a seed-shuffled permutation.
export function createNoise2D(random: () => number) {
  const permutation = Array.from({length:256},(_,i)=>i)
  for(let i=255;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[permutation[i],permutation[j]]=[permutation[j],permutation[i]]
  }
  const gradients=[[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]
  const skew=(Math.sqrt(3)-1)/2, unskew=(3-Math.sqrt(3))/6
  function corner(i:number,j:number,x:number,y:number){
    const t=.5-x*x-y*y
    if(t<=0)return 0
    const g=gradients[permutation[(i+permutation[j&255])&255]&7]
    return t**4*(g[0]*x+g[1]*y)
  }
  return (x:number,y:number)=>{
    const s=(x+y)*skew,i=Math.floor(x+s),j=Math.floor(y+s)
    const t=(i+j)*unskew
    const a=x-i+t,b=y-j+t
    const ix=Number(a>b),iy=1-ix
    return 70*(corner(i,j,a,b)+corner(i+ix,j+iy,a-ix+unskew,b-iy+unskew)+corner(i+1,j+1,a-1+2*unskew,b-1+2*unskew))
  }
}
