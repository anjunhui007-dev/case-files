// Sparse snapshots store XYZ and protection mask. Mask-only undo does not
// recalculate geometry, normals or the spatial tree.
export class History {
  constructor(max=24,bytes=24*1024*1024){this.max=max;this.bytes=bytes;this.undoStack=[];this.redoStack=[];this.active=null;this.changed=[];}
  begin(){this.active=new Map();}
  record(mesh,v){if(!this.active||this.active.has(v))return;const p=mesh.positions,k=v*3;this.active.set(v,[p[k],p[k+1],p[k+2],mesh.mask[v]]);}
  end(mesh){
    const a=this.active;this.active=null;if(!a?.size)return false;let count=0;
    const p=mesh.positions,m=mesh.mask;
    for(const [v,old] of a){const k=v*3;if(old[0]!==p[k]||old[1]!==p[k+1]||old[2]!==p[k+2]||old[3]!==m[v])count++;}
    if(!count)return false;
    const ids=new Uint32Array(count),before=new Float32Array(count*4),after=new Float32Array(count*4);let j=0;
    for(const [v,old] of a){const k=v*3;if(old[0]===p[k]&&old[1]===p[k+1]&&old[2]===p[k+2]&&old[3]===m[v])continue;ids[j]=v;before.set(old,j*4);after[j*4]=p[k];after[j*4+1]=p[k+1];after[j*4+2]=p[k+2];after[j*4+3]=m[v];j++;}
    this.undoStack.push({ids,before,after});this.redoStack.length=0;
    const size=e=>e.ids.byteLength+e.before.byteLength+e.after.byteLength;let bytes=this.undoStack.reduce((n,e)=>n+size(e),0);
    while(this.undoStack.length>this.max||(bytes>this.bytes&&this.undoStack.length>1))bytes-=size(this.undoStack.shift());return true;
  }
  apply(mesh,e,which){
    const a=e[which],p=mesh.positions,changed=this.changed;changed.length=0;
    for(let j=0;j<e.ids.length;j++){
      const v=e.ids[j],k=v*3,b=j*4;
      if(p[k]!==a[b]||p[k+1]!==a[b+1]||p[k+2]!==a[b+2]){p[k]=a[b];p[k+1]=a[b+1];p[k+2]=a[b+2];changed.push(v);}
      mesh.setMask(v,a[b+3]);
    }
    mesh.update(changed);
  }
  undo(mesh){const e=this.undoStack.pop();if(!e)return false;this.apply(mesh,e,'before');this.redoStack.push(e);return true;}
  redo(mesh){const e=this.redoStack.pop();if(!e)return false;this.apply(mesh,e,'after');this.undoStack.push(e);return true;}
  clear(){this.undoStack.length=0;this.redoStack.length=0;this.active=null;}
}
