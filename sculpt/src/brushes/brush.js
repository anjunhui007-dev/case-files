export function falloff(distance,radius){const t=Math.max(0,1-distance/radius);return t*t*(3-2*t);}
export class BrushEngine {
  constructor(history){this.history=history;this.grab=null;this.changed=[];this.smoothTargets=null;}
  dab(mesh,hit,settings,pressure=1){
    const r=settings.radius,s=settings.strength*pressure,p=mesh.positions,n=mesh.normals,h=hit.point;
    const ids=mesh.nearby(h,r,hit.normal,settings.frontOnly);
    if(!ids.length)return 0;
    const changed=this.changed;changed.length=0;
    if(settings.mode==='smooth'){
      if(!this.smoothTargets||this.smoothTargets.length!==p.length){this.smoothTargets=new Float32Array(p.length);}
      // Simultaneous targets prevent vertex ordering from affecting the brush.
      for(const v of ids){
        const k=v*3,px=p[k],py=p[k+1],pz=p[k+2];let x=0,y=0,z=0,c=0;
        for(let j=mesh.offsets[v];j<mesh.offsets[v+1];j++)for(let a=0;a<3;a++){const u=mesh.indices[mesh.faces[j]*3+a];if(u===v)continue;const q=u*3;x+=p[q];y+=p[q+1];z+=p[q+2];c++;}
        const w=falloff(Math.hypot(px-h[0],py-h[1],pz-h[2]),r)*s*0.7;
        this.smoothTargets[k]=px+(x/c-px)*w;this.smoothTargets[k+1]=py+(y/c-py)*w;this.smoothTargets[k+2]=pz+(z/c-pz)*w;
      }
      for(const v of ids){this.history.record(mesh,v);const k=v*3;p[k]=this.smoothTargets[k];p[k+1]=this.smoothTargets[k+1];p[k+2]=this.smoothTargets[k+2];changed.push(v);}
    }else{
      const sign=settings.mode==='dig'?-1:1;
      for(const v of ids){
        const k=v*3,w=falloff(Math.hypot(p[k]-h[0],p[k+1]-h[1],p[k+2]-h[2]),r);
        const d=sign*s*w*r*0.22;if(Math.abs(d)<1e-7)continue;
        this.history.record(mesh,v);p[k]+=n[k]*d;p[k+1]+=n[k+1]*d;p[k+2]+=n[k+2]*d;changed.push(v);
      }
    }
    mesh.update(changed);return changed.length;
  }
  startGrab(mesh,hit,settings){
    const ids=Uint32Array.from(mesh.nearby(hit.point,settings.radius,hit.normal,settings.frontOnly)),p=mesh.positions,base=new Float32Array(ids.length*3),weights=new Float32Array(ids.length);
    for(let j=0;j<ids.length;j++){const v=ids[j],k=v*3;base.set(p.subarray(k,k+3),j*3);weights[j]=falloff(Math.hypot(p[k]-hit.point[0],p[k+1]-hit.point[1],p[k+2]-hit.point[2]),settings.radius);this.history.record(mesh,v);}
    this.grab={ids,base,weights,point:Float32Array.from(hit.point),strength:settings.strength};return ids.length;
  }
  moveGrab(mesh,delta){
    const g=this.grab;if(!g)return 0;const p=mesh.positions;
    for(let j=0;j<g.ids.length;j++){const k=g.ids[j]*3,b=j*3,w=g.weights[j]*g.strength;for(let a=0;a<3;a++)p[k+a]=g.base[b+a]+delta[a]*w;}
    mesh.update(g.ids);return g.ids.length;
  }
  endGrab(){this.grab=null;}
}
