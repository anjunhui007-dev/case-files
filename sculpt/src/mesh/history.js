// Sparse per-stroke vertex snapshots. Undo stores only touched vertices.
export class History {
  constructor(max=24,bytes=24*1024*1024){this.max=max;this.bytes=bytes;this.undoStack=[];this.redoStack=[];this.active=null;}
  begin(){this.active=new Map();}
  record(mesh,v){if(!this.active||this.active.has(v))return;const p=mesh.positions,k=v*3;this.active.set(v,[p[k],p[k+1],p[k+2]]);}
  end(mesh){
    const a=this.active;this.active=null;if(!a?.size)return false;
    const ids=new Uint32Array(a.size),before=new Float32Array(a.size*3),after=new Float32Array(a.size*3);let j=0;
    for(const [v,p] of a){ids[j]=v;before.set(p,j*3);after.set(mesh.positions.subarray(v*3,v*3+3),j*3);j++;}
    this.undoStack.push({ids,before,after});this.redoStack.length=0;
    let b=this.undoStack.reduce((n,e)=>n+e.ids.byteLength+e.before.byteLength+e.after.byteLength,0);
    while(this.undoStack.length>this.max||(b>this.bytes&&this.undoStack.length>1)){const e=this.undoStack.shift();b-=e.ids.byteLength+e.before.byteLength+e.after.byteLength;}return true;
  }
  apply(mesh,e,which){for(let j=0;j<e.ids.length;j++)mesh.positions.set(e[which].subarray(j*3,j*3+3),e.ids[j]*3);mesh.update(e.ids);}
  undo(mesh){const e=this.undoStack.pop();if(!e)return false;this.apply(mesh,e,'before');this.redoStack.push(e);return true;}
  redo(mesh){const e=this.redoStack.pop();if(!e)return false;this.apply(mesh,e,'after');this.undoStack.push(e);return true;}
  clear(){this.undoStack.length=0;this.redoStack.length=0;this.active=null;}
}
