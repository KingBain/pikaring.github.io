export function mountInstances(T,scene,items,prefix,model) {
  const transform=new T.Object3D();
  const groups=[...new Set(items.map(p=>p.kind))].map(kind=>{
    const instances=items.filter(p=>p.kind===kind);
    const {geometry,material}=model(T,kind);
    const mesh=new T.InstancedMesh(geometry,material,instances.length);
    mesh.name=prefix+'-'+kind;
    mesh.frustumCulled=false;
    scene.add(mesh);
    return {mesh,instances};
  });
  // Refill only after crossing a 40 m cell. The extra ring is beyond
  // the 250 m fog limit, even at the far corner of a cell.
  let lastX,lastZ;
  return (x,z,night)=>{
    const cx=Math.floor(x/40)*40+20,cz=Math.floor(z/40)*40+20;
    for(const {mesh,instances} of groups) {
      mesh.material.color.setScalar(night?.16:1);
      if(cx===lastX && cz===lastZ)continue;
      mesh.count=0;
      for(const p of instances) {
        if((p.x-cx)**2+(p.z-cz)**2>290**2)continue;
        transform.position.set(p.x,p.y,p.z);
        transform.rotation.y=p.angle;
        transform.scale.setScalar(p.size??1);
        transform.updateMatrix();
        mesh.setMatrixAt(mesh.count++,transform.matrix);
      }
      mesh.visible=mesh.count>0;
      mesh.instanceMatrix.needsUpdate=true;
    }
    lastX=cx;lastZ=cz;
  };
}
