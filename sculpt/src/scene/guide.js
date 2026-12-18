// Surface-plane intersections, cached by mesh revision. No mesh modification.
export function symmetrySegments(mesh,axis){
  const out=[],p=mesh.positions,i=mesh.indices,eps=1e-7;
  mesh.bvh.planeFaces(axis,face=>{
    const ids=[i[face*3]*3,i[face*3+1]*3,i[face*3+2]*3],points=[];
    const add=v=>{if(!points.some(q=>Math.hypot(q[0]-v[0],q[1]-v[1],q[2]-v[2])<eps))points.push(v);};
    for(let e=0;e<3;e++){const a=ids[e],b=ids[(e+1)%3],x=p[a+axis],y=p[b+axis];
      if(Math.abs(x)<eps)add([p[a],p[a+1],p[a+2]]);
      if(x*y<0&&Math.abs(x)>eps&&Math.abs(y)>eps){const t=x/(x-y);add([p[a]+(p[b]-p[a])*t,p[a+1]+(p[b+1]-p[a+1])*t,p[a+2]+(p[b+2]-p[a+2])*t]);}
    }
    if(points.length===2)out.push({a:points[0],b:points[1],face});
  });return out;
}
export class SymmetryGuide{
  constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.world=new Float32Array(3);this.eye=new Float32Array(3);}
  draw(camera,o,axis,visible){
    const c=this.canvas,ctx=this.ctx,w=c.clientWidth,h=c.clientHeight,ratio=Math.min(2,devicePixelRatio||1);
    if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);}
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const k={x:0,y:1,z:2}[axis];if(!visible||k===undefined||!o)return;const mesh=o.mesh;
    if(this.mesh!==mesh||this.rev!==mesh.geometryRevision||this.axis!==k){this.mesh=mesh;this.rev=mesh.geometryRevision;this.axis=k;this.segments=symmetrySegments(mesh,k);}
    o.local(camera.eye,this.eye);const eye=this.eye,m=camera.vp,n=mesh.faceNormals;
    const project=p=>{const [x,y,z]=o.world(p,this.world),d=m[3]*x+m[7]*y+m[11]*z+m[15];return d<=.02?null:[((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*w*.5,(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5];};
    ctx.beginPath();
    for(const s of this.segments){const f=s.face*3,dx=eye[0]-s.a[0],dy=eye[1]-s.a[1],dz=eye[2]-s.a[2];if(dx*n[f]+dy*n[f+1]+dz*n[f+2]<=0)continue;const a=project(s.a),b=project(s.b);if(a&&b){ctx.moveTo(...a);ctx.lineTo(...b);}}
    ctx.lineWidth=3;ctx.strokeStyle='rgba(10,22,30,.7)';ctx.stroke();ctx.lineWidth=1.6;ctx.strokeStyle='#66f0df';ctx.stroke();
  }
}
