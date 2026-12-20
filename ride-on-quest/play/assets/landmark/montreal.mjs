// Hand-maintained 3D manifest, separate from the generated island sprite list.
// Original wayfinding props, not reconstructions. Local front is +Z.
// Authored parts: [colour, width, height, depth, centre X, Y, Z] in metres.
const red=0xb33d32, cream=0xffdf9b, iron=0x234554;
export const models = {
  ...Object.fromEntries(['basilica','market','clock','wheel'].flatMap(name=>
    [false,true].map(far=>[name+(far?'Far':''),{type:'architecture',name,far}]))),
  cross:{type:'skyline',name:'cross'},crossFar:{type:'skyline',name:'cross',far:true},
  mill:{type:'skyline',name:'mill'},millFar:{type:'skyline',name:'mill',far:true},
  beacon: {type:'authored', parts:[
    [iron,3,1.6,3,0,0,0], [red,1.8,6,1.8,0,3.7,0],
    [cream,1.84,1.3,1.84,0,4,0], [iron,2.8,.35,2.8,0,6.8,0],
    [cream,1.6,1.6,1.6,0,7.75,0], [red,2.4,.5,2.4,0,8.8,0],
    [iron,.8,.8,.8,0,9.3,0], [cream,.6,1,.15,0,2, .94]
  ]},
  beaconFar: {type:'authored', parts:[
    [red,2,8,2,0,3.2,0], [cream,2,2,2,0,8.2,0]
  ]},
  cairn: {type:'procedural', tiers:5, sides:8},
  cairnFar: {type:'procedural', tiers:1, sides:4}
};

export const placements = [
  {id:'quay-beacon', course:'old-port', edge:'aq-16-23723', anchor:'midpoint',
    east:16, south:0, yaw:-Math.PI/2, groundOffset:-.1, radius:2.2,
    model:'beacon', simplified:'beaconFar', simplifyAt:90, visibleTo:220},
  {id:'lookout-cairn', course:'mount-royal', anchor:'finish',
    east:-16, south:0, yaw:Math.PI/2, groundOffset:-.15, radius:2.2,
    model:'cairn', simplified:'cairnFar', simplifyAt:100, visibleTo:240},
  {id:'mount-royal-cross',course:'mount-royal',anchor:'finish',east:30,south:-45,
    yaw:-.61,groundOffset:0,radius:6,model:'cross',simplified:'crossFar',simplifyAt:125,visibleTo:245},
  {id:'five-roses',course:'old-port',anchor:'midpoint',edge:'aq-16-15282',east:74.8,south:59.25,
    yaw:-2.35,groundOffset:0,radius:18,model:'mill',simplified:'millFar',simplifyAt:135,visibleTo:245},
  ...[
    // Model, route edge, east, south, yaw, reservation half-width and half-depth.
    ['basilica','aq-85-88215',-39.16,-20.06,1.097,18,18],
    ['market','aq-97-547777',28.58,9.12,-1.880,15,28],
    ['clock','aq-16-23726',27.43,9.42,-1.901,9,9],
    ['wheel','aq-16-23724',28.14,10.41,-1.925,15,24]
  ].map(([model,edge,east,south,yaw,halfX,halfZ])=>({
    id:model,course:'old-port',anchor:'midpoint',edge,east,south,yaw,
    groundOffset:0,radius:Math.max(halfX,halfZ),halfX,halfZ,
    promenade:model==='wheel' || model==='clock',
    model,simplified:model+'Far',simplifyAt:105,visibleTo:245
  }))
];
