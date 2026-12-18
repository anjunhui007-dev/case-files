export function falloff(distance,radius){const t=Math.max(0,1-distance/radius);return t*t*(3-2*t);}
// A smooth union replaces the cusp of max(a,b) at the mirror seam.
export function blendAlpha(a,b){const m=Math.max(a,b);if(!m)return .5;const t=Math.min(1,Math.abs(a-b)/(m*.5));return .5+.5*Math.sign(a-b)*t*t*(3-2*t);}
export function blendWeight(a,b){const t=blendAlpha(a,b);return a*t+b*(1-t);}
const AXES={x:0,y:1,z:2};
export class BrushEngine {
  constructor(history){
    this.history=history;this.grab=null;this.changed=[];this.smoothTargets=null;this.ids=[];this.stamp=0;
    this.mirrorPoint=new Float32Array(3);this.mirrorNormal=new Float32Array(3);
  }
  // At most two BVH-local queries; union overlapping brush footprints so the
  // symmetry-plane area is never deformed twice in a single sample.
  collect(mesh,hit,settings){
    if(!this.marks||this.marks.length!==mesh.count){this.marks=new Uint32Array(mesh.count);this.weights=new Float32Array(mesh.count);this.mirrors=new Float32Array(mesh.count);this.stamp=0;}
    const id=this.ids;id.length=0;const stamp=++this.stamp,axis=AXES[settings.symmetry]??-1,r=settings.radius,p=mesh.positions;
    const accumulate=(point,normal,mirror)=>{
      const candidates=mesh.nearby(point,r,normal,settings.frontOnly);
      for(const v of candidates){
        const k=v*3,w=falloff(Math.hypot(p[k]-point[0],p[k+1]-point[1],p[k+2]-point[2]),r);if(w<=1e-7)continue;
        if(this.marks[v]!==stamp){this.marks[v]=stamp;this.weights[v]=0;this.mirrors[v]=0;id.push(v);}
        if(mirror)this.mirrors[v]=w;else this.weights[v]=w;
      }
    };
    accumulate(hit.point,hit.normal,false);
    if(axis>=0){
      this.mirrorPoint.set(hit.point);this.mirrorNormal.set(hit.normal);this.mirrorPoint[axis]*=-1;this.mirrorNormal[axis]*=-1;
      accumulate(this.mirrorPoint,this.mirrorNormal,true);
    }
    return axis;
  }
  dab(mesh,hit,settings,pressure=1){
    const r=settings.radius,s=settings.strength*pressure,p=mesh.positions,n=mesh.normals,mask=mesh.mask,h=hit.point;
    this.collect(mesh,hit,settings);const ids=this.ids,changed=this.changed;changed.length=0;
    if(!ids.length)return 0;
    if(settings.mode==='mask'||settings.mode==='unmask'){
      const sign=settings.mode==='mask'?1:-1;let count=0;
      for(const v of ids){
        const w=blendWeight(this.weights[v],this.mirrors[v]),next=Math.max(0,Math.min(1,mask[v]+sign*w*s*1.8));
        if(Math.abs(next-mask[v])<1e-7)continue;this.history.record(mesh,v);if(mesh.setMask(v,next))count++;
      }return count;
    }
    if(settings.mode==='smooth'||settings.mode==='flatten'){
      if(!this.smoothTargets||this.smoothTargets.length!==p.length)this.smoothTargets=new Float32Array(p.length);
      // Simultaneous targets prevent vertex ordering from affecting the brush.
      for(const v of ids){
        const k=v*3,px=p[k],py=p[k+1],pz=p[k+2],w=blendWeight(this.weights[v],this.mirrors[v])*s*(1-mask[v])*.7;
        if(w<1e-7)continue;let tx=px,ty=py,tz=pz;
        if(settings.mode==='smooth'){
          let x=0,y=0,z=0,c=0;for(let j=mesh.offsets[v];j<mesh.offsets[v+1];j++)for(let a=0;a<3;a++){const u=mesh.indices[mesh.faces[j]*3+a];if(u===v)continue;const q=u*3;x+=p[q];y+=p[q+1];z+=p[q+2];c++;}
          if(!c)continue;tx=px+(x/c-px)*w;ty=py+(y/c-py)*w;tz=pz+(z/c-pz)*w;
        }else{
          const alpha=blendAlpha(this.weights[v],this.mirrors[v]),n=hit.normal,m=this.mirrorNormal,hp=this.mirrorPoint;
          const d=((px-h[0])*n[0]+(py-h[1])*n[1]+(pz-h[2])*n[2])*w*alpha;
          const e=((px-hp[0])*m[0]+(py-hp[1])*m[1]+(pz-hp[2])*m[2])*w*(1-alpha);
          tx=px-n[0]*d-m[0]*e;ty=py-n[1]*d-m[1]*e;tz=pz-n[2]*d-m[2]*e;
        }
        this.smoothTargets[k]=tx;this.smoothTargets[k+1]=ty;this.smoothTargets[k+2]=tz;changed.push(v);
      }
      for(const v of changed){this.history.record(mesh,v);const k=v*3;p[k]=this.smoothTargets[k];p[k+1]=this.smoothTargets[k+1];p[k+2]=this.smoothTargets[k+2];}
    }else{
      const sign=settings.mode==='dig'?-1:1;
      for(const v of ids){
        const k=v*3,w=blendWeight(this.weights[v],this.mirrors[v])*(1-mask[v]),d=sign*s*w*r*.22;
        if(Math.abs(d)<1e-7)continue;this.history.record(mesh,v);p[k]+=n[k]*d;p[k+1]+=n[k+1]*d;p[k+2]+=n[k+2]*d;changed.push(v);
      }
    }
    mesh.update(changed);return changed.length;
  }
  startGrab(mesh,hit,settings){
    const axis=this.collect(mesh,hit,settings),ids=Uint32Array.from(this.ids.filter(v=>mesh.mask[v]<.999999)),p=mesh.positions,base=new Float32Array(ids.length*3),weights=new Float32Array(ids.length),signed=new Float32Array(ids.length);
    for(let j=0;j<ids.length;j++){
      const v=ids[j],k=v*3,max=blendWeight(this.weights[v],this.mirrors[v]),allow=1-mesh.mask[v];base.set(p.subarray(k,k+3),j*3);
      weights[j]=max*allow;signed[j]=max*(2*blendAlpha(this.weights[v],this.mirrors[v])-1)*allow;this.history.record(mesh,v);
    }
    this.grab={ids,base,weights,signed,axis,strength:settings.strength};return ids.length;
  }
  moveGrab(mesh,delta){
    const g=this.grab;if(!g)return 0;const p=mesh.positions;
    for(let j=0;j<g.ids.length;j++){const k=g.ids[j]*3,b=j*3;for(let a=0;a<3;a++){const w=(a===g.axis?g.signed[j]:g.weights[j])*g.strength;p[k+a]=g.base[b+a]+delta[a]*w;}}
    mesh.update(g.ids);return g.ids.length;
  }
  endGrab(){this.grab=null;}
}
