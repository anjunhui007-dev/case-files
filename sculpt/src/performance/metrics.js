export class Metrics{
  constructor(){this.last=0;this.average=0;this.samples=0;this.cpu=0;this.slow=0;this.updated=0;this.lastFps=null;this.lastActiveCpu=null;}
  frame(start,raf,renderer,interactive){
    const gap=raf-this.last;this.last=raf;this.cpu=performance.now()-start;
    // Ignore idle gaps: the viewer deliberately stops rendering when unchanged.
    if(gap>0&&gap<120){this.average=this.samples?this.average*.85+gap*.15:gap;this.samples++;}
    else{this.samples=0;this.average=0;}
    if(interactive){this.lastActiveCpu=this.cpu;if(this.samples>1)this.lastFps=Math.round(1000/this.average);}
    if(interactive&&this.samples>2&&this.average>24){this.slow++;if(this.slow>8&&renderer.scale>.75){renderer.scale=Math.max(.75,renderer.scale*.85);this.slow=0;}}else this.slow=0;
  }
  get fps(){return this.samples>1?Math.round(1000/this.average):this.lastFps;}
}
