export class PointerInput {
  constructor(canvas,app){
    this.canvas=canvas;this.app=app;this.pointers=new Map();this.state='idle';this.pending=null;this.last=null;this.gesture=null;this.ray=new Float32Array(3);this.delta=new Float32Array(3);this.hit={face:0,t:0,u:0,v:0,point:new Float32Array(3),normal:new Float32Array(3)};
    canvas.addEventListener('pointerdown',e=>this.down(e));canvas.addEventListener('pointermove',e=>this.move(e));canvas.addEventListener('pointerup',e=>this.up(e));canvas.addEventListener('pointercancel',e=>this.up(e,true));canvas.addEventListener('lostpointercapture',e=>{if(this.pointers.has(e.pointerId))this.up(e,true);});
    canvas.addEventListener('pointerleave',()=>{if(this.state==='idle'){app.showCursor(null);}});
    canvas.addEventListener('wheel',e=>{e.preventDefault();app.camera.zoom(Math.exp(e.deltaY*.001));app.prepareCamera();app.showCursor(null);app.request();},{passive:false});
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
  }
  point(e){const b=this.canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top,pressure:e.pointerType==='pen'&&e.pressure>0?Math.max(.12,e.pressure):1,type:e.pointerType};}
  pick(x,y){const a=this.app,c=this.canvas;a.camera.ray(x,y,c.clientWidth,c.clientHeight,this.ray);return a.mesh.pick(a.camera.eye,this.ray,this.hit);}
  down(e){
    if(this.app.busy)return;
    if(e.button!==0&&e.button!==1&&e.button!==2)return;
    e.preventDefault();
    const p=this.point(e);this.pointers.set(e.pointerId,p);try{this.canvas.setPointerCapture(e.pointerId);}catch{}
    const a=this.app;
    if(this.pointers.size>=2){this.finish();this.state='gesture';this.gesture=this.gestureValue();a.showCursor(null);return;}
    this.last=p;this.pending=null;a.prepareCamera();
    if(a.settings.mode==='orbit'||e.button!==0||e.shiftKey||!this.pick(p.x,p.y)){
      this.state='orbit';a.showCursor(null);return;
    }
    this.state='sculpt';a.history.begin();
    if(a.settings.mode==='grab'){a.brush.startGrab(a.mesh,this.hit,a.settings);this.plane=Float32Array.from(a.camera.forward);this.anchor=Float32Array.from(this.hit.point);}
    else{a.lastAffected=a.brush.dab(a.mesh,this.hit,a.settings,p.pressure);this.lastDab=p;}
    this.cursor(p);a.request();
  }
  gestureValue(){const [a,b]=this.pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y))};}
  move(e){
    const p=this.point(e),a=this.app;
    if(this.pointers.has(e.pointerId)){
      this.pointers.set(e.pointerId,p);
      if(this.state==='gesture'){
        if(this.pointers.size<2)return;const g=this.gestureValue(),old=this.gesture;
        a.camera.zoom(old.d/g.d);a.camera.pan(g.x-old.x,g.y-old.y,this.canvas.clientHeight);this.gesture=g;a.prepareCamera();a.request();return;
      }
      if(this.state==='orbit'){
        if(this.last){a.camera.orbit(p.x-this.last.x,p.y-this.last.y);a.prepareCamera();a.request();}this.last=p;return;
      }
      if(this.state==='sculpt'){this.pending=p;a.request();return;}
    }
    if(this.state==='idle'&&e.pointerType!=='touch'){this.pending=p;a.request();}
  }
  process(){
    const p=this.pending;if(!p)return;this.pending=null;
    const a=this.app;
    if(this.state==='sculpt'){
      if(a.settings.mode==='grab'){
        a.camera.ray(p.x,p.y,this.canvas.clientWidth,this.canvas.clientHeight,this.ray);
        const n=this.plane,h=this.anchor,o=a.camera.eye,d=this.ray,den=d[0]*n[0]+d[1]*n[1]+d[2]*n[2];
        if(Math.abs(den)>.0001){const t=((h[0]-o[0])*n[0]+(h[1]-o[1])*n[1]+(h[2]-o[2])*n[2])/den;for(let k=0;k<3;k++)this.delta[k]=Math.max(-4,Math.min(4,o[k]+d[k]*t-h[k]));a.lastAffected=a.brush.moveGrab(a.mesh,this.delta);}
        this.cursor(p);this.last=p;return;
      }
      const prev=this.lastDab||p,d=Math.hypot(p.x-prev.x,p.y-prev.y);
      const projected=a.camera.pixelRadius(a.settings.radius,this.hit.point,this.canvas.clientHeight);
      const spacing=Math.max(3,Math.min(18,projected*.24));
      if(d>=spacing){
        const steps=Math.min(8,Math.max(1,Math.floor(d/spacing)));
        let affected=0;
        for(let i=1;i<=steps;i++){const t=i/steps,x=prev.x+(p.x-prev.x)*t,y=prev.y+(p.y-prev.y)*t;if(this.pick(x,y))affected+=a.brush.dab(a.mesh,this.hit,a.settings,p.pressure);}
        a.lastAffected=affected;this.lastDab=p;
      }
      this.cursor(p);this.last=p;
    }else if(this.state==='idle')this.cursor(p);
  }
  cursor(p){const a=this.app;if(a.settings.mode==='orbit'){a.showCursor(null);return;}if(this.pick(p.x,p.y)){a.showCursor({x:p.x,y:p.y,r:a.camera.pixelRadius(a.settings.radius,this.hit.point,this.canvas.clientHeight)});}else a.showCursor(null);}
  finish(){
    this.process();if(this.state==='sculpt'){const a=this.app;a.brush.endGrab();if(a.history.end(a.mesh))a.changed();}
    this.pending=null;this.last=null;this.lastDab=null;
  }
  up(e,cancel=false){
    if(!this.pointers.has(e.pointerId))return;
    const p=this.point(e);if(this.state==='sculpt'&&!cancel)this.pending=p;
    this.pointers.delete(e.pointerId);
    if(this.state==='gesture'){
      if(this.pointers.size>=2){this.gesture=this.gestureValue();return;}
      this.state=this.pointers.size===1?'orbit':'idle';this.last=this.pointers.values().next().value||null;
    }else{this.finish();this.state='idle';}
    if(p.type==='touch'||cancel)this.app.showCursor(null);else this.cursor(p);
    this.app.request();
  }
}
