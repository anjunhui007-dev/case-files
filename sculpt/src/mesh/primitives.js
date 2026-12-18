import {sphere} from './topology.js?v=5';
export const SHAPES=Object.freeze(['sphere','cube','cylinder','capsule']);
export const SHAPE_NAMES=Object.freeze({sphere:'구체',cube:'큐브',cylinder:'원통',capsule:'캡슐'});
// The same welded, nested icosphere connectivity works for every sculpt base.
// Radial mapping keeps shapes closed and lets old projects keep their topology.
export function primitive(level,shape='sphere'){
  if(!SHAPES.includes(shape))throw Error('지원하지 않는 기본 도형입니다.');
  const t=sphere(level),p=t.positions;
  if(shape==='sphere')return {...t,shape};
  for(let k=0;k<p.length;k+=3){
    const x=p[k],y=p[k+1],z=p[k+2],r=Math.hypot(x,z);
    let scale=1;
    if(shape==='cube')scale=.73/Math.max(Math.abs(x),Math.abs(y),Math.abs(z));
    else if(shape==='cylinder')scale=Math.min(.79/Math.max(r,1e-8),.94/Math.max(Math.abs(y),1e-8));
    else{
      // Ray/capsule intersection: radius .64, segment y=-.44..+.44.
      const radius=.64,half=.44,cyl=radius/Math.max(r,1e-8);
      if(Math.abs(y*cyl)<=half)scale=cyl;
      else{const a=half*Math.abs(y);scale=a+Math.sqrt(Math.max(0,a*a+radius*radius-half*half));}
    }
    p[k]=x*scale;p[k+1]=y*scale;p[k+2]=z*scale;
  }
  return {...t,shape};
}
