import * as T from "./vendor/three.module.min.js";

import { makeBoard, softBox } from "./boards.js?v=26";
import { makeLaptop } from "./laptop.js?v=26";
import { onTheme } from "../theme.js?v=1";
import { makeMonkey } from "./monkey.js?v=26";
import { makeCores } from "./cores.js?v=26";

const vec = (x, y, z) => new T.Vector3(x, y, z);
const material = color => new T.MeshStandardMaterial({ color, roughness: .74 });

function part(parent, geometry, surface, x, y, z) {
  const mesh = new T.Mesh(geometry, surface);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function box(parent, surface, x, y, z, w, h, d) {
  return part(parent, new T.BoxGeometry(w, h, d), surface, x, y, z);
}

function oval(parent, surface, x, y, z, w, h, d) {
  const mesh = part(parent, new T.SphereGeometry(1, 32, 20), surface, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

function cable(parent, points, surface, radius) {
  const curve = new T.CatmullRomCurve3(points.map(([x,y,z]) => vec(x,y,z)));
  curve.mesh = part(parent, new T.TubeGeometry(curve, 48, radius, 8, false), surface, 0, 0, 0);
  return curve;
}

function shadow(parent, x, z, width, depth, texture) {
  const shade = part(parent,new T.PlaneGeometry(width,depth),
    new T.MeshBasicMaterial({ map:texture, transparent:true, depthWrite:false }),x,.013,z);
  shade.rotation.x=-Math.PI/2;
}

// Soft boxes for the metal parts to reflect.
function studio(renderer) {
  const room=new T.Scene(); room.background=new T.Color(0x6f766d);
  const panel=(color,x,y,z,w,h,d)=>box(room,new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(2.6)}),x,y,z,w,h,d);
  panel(0xfff6e6,0,9,0,9,.2,5); panel(0xeef4ff,-9,4,3,.2,5,7); panel(0xfff3e0,8,3,-4,.2,3,5);
  box(room,new T.MeshBasicMaterial({color:0x59614f}),0,-6,0,20,.2,20);
  const generator=new T.PMREMGenerator(renderer);
  const map=generator.fromScene(room,.03).texture;
  generator.dispose();
  return map;
}

// Remember each material's own opacity so a whole model can fade and come back.
function fader(objects) {
  const materials=new Map(),meshes=[];
  for(const object of objects)object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    meshes.push([mesh,mesh.castShadow]);
    materials.set(mesh.material,{opacity:mesh.material.opacity,transparent:mesh.material.transparent});
  });
  let shown=1;
  return amount=>{
    if(amount===shown)return false;
    shown=amount;
    for(const [mat,base] of materials){
      const transparent=base.transparent || amount<1;
      if(mat.transparent!==transparent){mat.transparent=transparent;mat.needsUpdate=true;}
      mat.opacity=base.opacity*amount;
    }
    for(const [mesh,casts] of meshes){mesh.visible=amount>.01;mesh.castShadow=casts && amount>.5;}
    return true;
  };
}

export function createViewer(demo, choose, onLaptop) {
  const stage=demo.querySelector(".scene-view");
  const renderer=new T.WebGLRenderer({ antialias:true, alpha:false, powerPreference:"low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label","Rotatable model of the neural interface. Use arrow keys to rotate, or use the stage buttons below.");
  stage.prepend(canvas);
  const scene=new T.Scene();
  scene.background=new T.Color(0xf3f3f3);
  const camera=new T.OrthographicCamera(-6,6,4,-4,.1,60);
  const overviewCenter=vec(1.28,.42,.05), OVERVIEW_SPAN=[6.7,2.65];
  const target=overviewCenter.clone();
  const sky=new T.HemisphereLight(0xfffcf2,0x899884,.75);
  const sun=new T.DirectionalLight(0xfff4dc,2.1);
  sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.0004; sun.shadow.normalBias=.008; sun.shadow.radius=3;
  // Travels with the camera and lights the underside when a board is tipped over.
  const fill=new T.DirectionalLight(0xffffff,0);
  scene.add(sky,sun,sun.target,fill,fill.target);
  scene.environment=studio(renderer);
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFSoftShadowMap;
  // Shadows only change when a model moves or fades, so refresh them on demand.
  renderer.shadowMap.autoUpdate=false;
  function aimShadow(center,reach) {
    sun.target.position.copy(center); sun.position.copy(center).add(vec(-4,8,5));
    Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:1,far:20});
    sun.shadow.camera.updateProjectionMatrix(); renderer.shadowMap.needsUpdate=true;
  }
  const floor=new T.GridHelper(32,64,0xcccccc,0xdadada);
  floor.material.transparent=true; floor.material.opacity=.65; scene.add(floor);

  const coords=[[-3.18,0,.1],[-.75,0,-1.02],[2.55,0,-.12],[-.28,0,1.55],[5.95,0,.25]];
  const nodes=coords.map((point,i)=>{
    const g=new T.Group(); g.position.set(...point); g.userData.step=i; scene.add(g); return g;
  });
  const [headGreen,headAmber]=makeMonkey(nodes[0]);
  nodes[0].traverse(mesh=>{mesh.castShadow=mesh.receiveShadow=true;});
  // Four identical headstages sit side by side. Copies share geometry and textures.
  const RHD_SCALE=.62,RHD_PITCH=.68;
  const headstage=new T.Group(),headstagePorts=makeBoard(headstage,"RHD2132");
  const recorders=[0,1,2,3].map(i=>{
    const board=i ? headstage.clone() : headstage,z=(i-1.5)*RHD_PITCH;
    board.position.z=z; board.scale.setScalar(RHD_SCALE); nodes[1].add(board);
    const port=([x,y,depth])=>[x*RHD_SCALE,y*RHD_SCALE,z+depth*RHD_SCALE];
    return {electrode:port(headstagePorts.electrode),digital:port(headstagePorts.digital)};
  });
  const processor=makeBoard(nodes[2],"STM32H747"), stimulator=makeBoard(nodes[3],"RHS2116");
  const laptop=makeLaptop(nodes[4]);

  const soft=document.createElement("canvas"); soft.width=soft.height=96;
  const ctx=soft.getContext("2d"), grad=ctx.createRadialGradient(48,48,0,48,48,48);
  grad.addColorStop(0,"rgba(48,67,42,.2)"); grad.addColorStop(1,"rgba(48,67,42,0)");
  ctx.fillStyle=grad; ctx.fillRect(0,0,96,96);
  const shadeTexture=new T.CanvasTexture(soft);
  coords.forEach(([x,,z],i)=>shadow(scene,x,z,[2.8,2.1,3.3,2.8,3.7][i],[2,3.5,3.1,2,2.8][i],shadeTexture));

  const ground=part(scene,new T.PlaneGeometry(30,30),new T.ShadowMaterial({color:0x2b3a27,opacity:.26,depthWrite:false}),0,.008,0);
  ground.rotation.x=-Math.PI/2; ground.receiveShadow=true;

  // Each lead owns its materials, so it can fade apart from the others.
  const plugs=[];
  function plug(node,port,direction,wide,surfaces,scale=1) {
    const group=new T.Group(); group.scale.setScalar(scale);
    group.position.set(...port).add(vec(coords[node][0],0,coords[node][2]));
    part(group,softBox(.13,.095,wide,.012,.008),surfaces.shell,direction*.07,0,0);
    const sleeve=part(group,new T.CylinderGeometry(.05,.062,.2,20),surfaces.sleeve,direction*.22,0,0);
    sleeve.rotation.z=-direction*Math.PI/2;
    group.userData.rest=group.position.y;
    scene.add(group); plugs.push({group,node});
    // The wire starts inside the sleeve and leaves along its axis.
    const at=x=>[group.position.x+direction*x*scale,group.position.y,group.position.z];
    return {group,near:at(.24),far:at(.42)};
  }
  // Moulded USB plug: a metal tip in the port, a grip and a strain relief.
  function usbPlug(node,port,direction,wide,high,surfaces) {
    const group=new T.Group();
    group.position.set(...port).add(vec(coords[node][0],0,coords[node][2]));
    group.userData.rest=group.position.y;
    part(group,softBox(.09,high*.62,wide*.72,.012,.004),surfaces.tip,direction*.015,0,0);
    part(group,softBox(.19,high,wide,.02,.01),surfaces.grip,direction*.14,0,0);
    const relief=part(group,new T.CylinderGeometry(.02,.03,.11,18),surfaces.grip,direction*.28,0,0);
    relief.rotation.z=-direction*Math.PI/2;
    scene.add(group); plugs.push({group,node});
    const at=x=>[group.position.x+direction*x,group.position.y,group.position.z];
    return {group,near:at(.3),far:at(.4)};
  }
  function usbLead(color,board,wide,port,reverse) {
    const surfaces={grip:material(color),tip:new T.MeshStandardMaterial({color:0xc9cccd,roughness:.3,metalness:.8})};
    const a=usbPlug(2,board,1,wide,.082,surfaces),b=usbPlug(4,port,-1,.135,.062,surfaces);
    const points=[a.near,a.far,b.far,b.near];
    const curve=cable(scene,reverse ? points.reverse() : points,material(color),.021);
    curve.parts=[curve.mesh,a.group,b.group];
    curve.parts.forEach(object=>object.traverse(mesh=>{mesh.castShadow=mesh.receiveShadow=true;}));
    return curve;
  }
  function lead(color,radius,build) {
    const surfaces={shell:material(0xe2dbc3),sleeve:material(0x25282a)};
    const ends=[];
    const points=build((node,port,direction,wide,scale)=>{const end=plug(node,port,direction,wide,surfaces,scale);ends.push(end.group);return end;});
    const curve=cable(scene,points,material(color),radius);
    curve.parts=[curve.mesh,...ends];
    curve.parts.forEach(object=>object.traverse(mesh=>{mesh.castShadow=mesh.receiveShadow=true;}));
    return curve;
  }
  const green=0x638872,amber=0xb98857;
  // Each headstage has one lead from the head and one to its own port on the controller.
  function recordingLeads(i){
    const {electrode,digital}=recorders[i],slot=processor.slots[i],spread=(i-1.5)*.05;
    return [
      lead(green,.026,join=>{
        const a=join(1,electrode,-1,.86,RHD_SCALE);
        return [[headGreen[0],headGreen[1],headGreen[2]+spread*.5],[-2.62,1.66-i*.07,-.95+i*.27],a.far,a.near];
      }),
      lead(green,.026,join=>{
        const a=join(1,digital,1,.34,RHD_SCALE),b=join(2,slot,-1,.18);
        return [a.near,a.far,b.far,b.near];
      }),
    ];
  }
  const routes=[
    ...recordingLeads(0),
    lead(amber,.036,join=>{
      const a=join(2,processor.slots[6],-1,.18),b=join(3,stimulator.digital,1,.42);
      return [a.near,a.far,b.far,b.near];
    }),
    lead(amber,.036,join=>{const a=join(3,stimulator.electrode,-1,.5);return [a.near,a.far,[-2.08,.95,1.12],[-2.5,1.78,.5],headAmber];}),
    usbLead(0xe9eae6,processor.typeC,.19,laptop.usb[1],false),
    usbLead(0x2b2e31,processor.micro,.17,laptop.usb[0],true),
    ...recordingLeads(1),...recordingLeads(2),...recordingLeads(3),
  ];
  // Flex the visual leads near their connectors as a package lifts off the grid.
  const endpoints=[[0,1],[1,2],[2,3],[3,0],[2,4],[4,2],[0,1],[1,2],[0,1],[1,2],[0,1],[1,2]];
  // The recording route through each headstage: head to board, board to controller.
  const recording=[[0,1],[6,7],[8,9],[10,11]];
  const leadRest=routes.map(curve=>curve.mesh.geometry.attributes.position.array.slice());
  function leadLift(index,t){
    const [from,to]=endpoints[index];
    return nodes[from].position.y*(1-T.MathUtils.smoothstep(t,0,.45))
      + nodes[to].position.y*T.MathUtils.smoothstep(t,.55,1);
  }
  const haloMap=document.createElement("canvas");haloMap.width=haloMap.height=128;
  const haloCtx=haloMap.getContext("2d");
  const haloGradient=haloCtx.createRadialGradient(64,64,0,64,64,64);
  haloGradient.addColorStop(0,"rgba(255,255,255,.55)");
  haloGradient.addColorStop(.56,"rgba(255,255,255,.55)");
  haloGradient.addColorStop(1,"rgba(255,255,255,0)");
  haloCtx.fillStyle=haloGradient;haloCtx.fillRect(0,0,128,128);
  const lightMap=new T.CanvasTexture(haloMap);
  const halos=nodes.map((group,i)=>{
    const mat=new T.MeshBasicMaterial({map:lightMap,color:0xe1e0db,transparent:true,opacity:0,depthWrite:false});
    const pad=part(scene,new T.PlaneGeometry([2.85,2.2,3.5,2.85,3.9][i],[1.9,3.5,3.2,1.9,3][i]),mat,group.position.x,.026,group.position.z);
    pad.rotation.x=-Math.PI/2;
    return pad;
  });
  let hovered=null;
  const nameplate=document.createElement("span");
  nameplate.className="model-nameplate";nameplate.hidden=true;
  stage.append(nameplate);
  const names=["Monkey · signal source","Four Intan RHD2132 · recording","STM32H747 · processing","Intan RHS2116 · feedback","Laptop · control and display"];
  function hover(index){
    if(index===hovered)return;
    hovered=index;
    nameplate.hidden=index===null;
    nameplate.textContent=index===null?"":names[index];
    canvas.style.cursor=index===null?"":"pointer";
    schedule();
  }
  const amounts=nodes.map(()=>0);
  function shadeHover(dt){
    let moved=false;
    for(let i=0;i<nodes.length;i++){
      const goal=i===hovered?1:0;
      const next=reduced.matches ? goal : T.MathUtils.damp(amounts[i],goal,14,dt);
      const amount=Math.abs(next-goal)<.002?goal:next;
      if(amount===amounts[i] && !(reduced.matches && nodes[i].position.y))continue;
      amounts[i]=amount;
      nodes[i].position.y=reduced.matches?0:.13*amount;
      halos[i].material.opacity=amount*.38;
      moved=true;
    }
    if(!moved)return;
    renderer.shadowMap.needsUpdate=true;
    for(const {group,node} of plugs)group.position.y=group.userData.rest+nodes[node].position.y;
    routes.forEach((curve,i)=>{
      const pos=curve.mesh.geometry.attributes.position;
      for(let row=0;row<=48;row++){
        const offset=leadLift(i,row/48);
        for(let k=0;k<9;k++){
          const idx=row*9+k;
          pos.setY(idx,leadRest[i][idx*3+1]+offset);
        }
      }
      pos.needsUpdate=true;
    });
  }
  const pulse=oval(scene,new T.MeshBasicMaterial({color:0x325e46}),0,0,0,.085,.085,.085);
  const echoes=[1,2,3].map(()=>oval(scene,pulse.material,0,0,0,.06,.06,.06));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let azimuth=.12,elevation=.66,zoom=1,step=0,frame=0,last=0,phase=0,visible=false;
  const bounds=nodes.map(node=>new T.Box3().setFromObject(node));
  // Half-extents in world units keep the same composition when the viewport changes.
  const span=new T.Vector2(...OVERVIEW_SPAN);
  const resetButton=demo.querySelector('[data-view="reset"]');
  const returnButton=demo.querySelector('[data-view="return"]');
  // Beside the control panel, the camera looks down on everything except the laptop.
  let system=false;
  const SYSTEM={center:vec(-.5,.2,.45),span:new T.Vector2(4.55,3.3),azimuth:0,elevation:1.12};
  const effects=makeEffects();
  // The STM32 package lifts under the pointer. Choosing it opens a magnifier beside the board.
  const chipAt=vec(...processor.chip).add(vec(coords[2][0],0,coords[2][2]));
  const chipRest=processor.chipParts.map(mesh=>mesh.position.y);
  const chipCorners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>chipAt.clone().add(vec(x*.24,-.06,z*.24)));
  const chipTarget=part(scene,new T.BoxGeometry(.52,.34,.52),new T.MeshBasicMaterial({visible:false}),chipAt.x,chipAt.y+.08,chipAt.z);
  const chipCue=new T.LineLoop(new T.BufferGeometry().setFromPoints(chipCorners),new T.LineBasicMaterial({color:0xc8f5d9,transparent:true}));
  scene.add(chipCue);
  const cores=makeCores(stage);
  let overPackage=false,chipLift=0,lens=false,boardPose=null;
  function liftChip(now,dt){
    const ready=inspected===2 && !flight;
    const goal=lens || (ready && overPackage) || (inspected===null && (step===3 || beat?.word===1)) ? .13 : 0;
    const next=reduced.matches ? goal : T.MathUtils.damp(chipLift,goal,11,dt);
    const lift=Math.abs(next-goal)<.001 ? goal : next;
    if(lift!==chipLift){
      chipLift=lift;
      processor.chipParts.forEach((mesh,i)=>{mesh.position.y=chipRest[i]+lift;});
      renderer.shadowMap.needsUpdate=true;
    }
    chipCue.visible=ready && elevation>0;
    chipCue.material.opacity=lens || overPackage || reduced.matches ? .95 : .4+.35*Math.sin(now/320);
    return lift!==goal;
  }
  function pointAtChip(on){
    if(on===overPackage)return;
    overPackage=on;
    canvas.style.cursor=on ? "pointer" : "";
    nameplate.hidden=!on || lens;
    if(on)nameplate.textContent="STM32H747 · select to look inside";
    schedule();
  }
  let inspected=null, savedOverview=null, flight=null;
  // While a board is inspected, everything unrelated recedes into the background.
  const faders=[...nodes.map(node=>({touches:[node.userData.step],apply:fader([node])})),
    ...routes.map((route,i)=>({touches:endpoints[i],apply:fader(route.parts)}))];
  const presence=faders.map(()=>1);
  // What each step highlights in the full view: models, leads, and the leads its signal follows.
  const headLeads=recording.map(pair=>pair[0]),boardLeads=recording.map(pair=>pair[1]);
  const FOCUS=[
    {signal:[]},
    {nodes:[0,1],leads:headLeads,signal:[0]},
    {nodes:[1,2],leads:boardLeads,signal:[1]},
    {nodes:[2],leads:[],signal:[]},
    {nodes:[2,3,0],leads:[2,3],signal:[2,3]},
    {nodes:[2,4],leads:[4,5],signal:[4,5]},
  ];
  const DIM=.14;
  // The overview follows one full loop. The chip rises while it predicts, as a copy goes to the laptop.
  const LOOP=[
    {route:0,ms:1200,word:0},{route:1,ms:1200,word:0},
    {route:4,ms:1300,word:1},
    {route:2,ms:1100,word:2},{route:3,ms:1400,word:2},
    {ms:700,word:-1},
  ];
  const LOOP_MS=LOOP.reduce((sum,beat)=>sum+beat.ms,0);
  const track=document.createElement("p");
  track.className="loop-track"; track.setAttribute("aria-hidden","true");
  const words=["Record","Predict","Stimulate"].map(text=>{
    const word=document.createElement("span"); word.textContent=text; track.append(word); return word;
  });
  stage.append(track);
  let beat=null;
  // Where the signal is now: its route and how far along it has travelled.
  function advanceSignal(ms){
    const legs=FOCUS[step].signal,total=step===0 ? LOOP_MS : Math.max(1,legs.length)*950;
    phase=(phase+ms/total)%1;
    track.hidden=step!==0;
    if(step!==0){
      const along=phase*legs.length;
      beat=null;
      return legs.length ? {route:legs[Math.floor(along)],t:along%1} : null;
    }
    let time=phase*LOOP_MS,i=0;
    while(time>=LOOP[i].ms && i<LOOP.length-1)time-=LOOP[i++].ms;
    if(beat!==LOOP[i]){
      beat=LOOP[i];
      words.forEach((word,k)=>word.classList.toggle("is-on",reduced.matches || k===beat.word));
    }
    return beat.route===undefined ? null : {route:beat.route,t:Math.min(.999,time/beat.ms)};
  }
  function highlighted(i){
    const {nodes:models,leads}=FOCUS[step];
    return !models || (i<nodes.length ? models.includes(i) : leads.includes(i-nodes.length));
  }
  function fadeOthers(seconds) {
    faders.forEach(({touches,apply},i)=>{
      const goal=inspected===null ? (highlighted(i) ? 1 : DIM) :
        (system ? !touches.includes(4) : touches.includes(inspected)) ? 1 : 0;
      // Bring a model back quickly, before the camera reaches it.
      const change=reduced.matches ? 1 : seconds/(goal>presence[i] ? .35 : .9);
      presence[i]=goal>presence[i] ? Math.min(goal,presence[i]+change) : Math.max(goal,presence[i]-change);
      if(apply(presence[i]))renderer.shadowMap.needsUpdate=true;
    });
  }
  aimShadow(vec(1.2,0,.1),6.9);

  const INSPECT_AZIMUTH=-.38;
  const shortTurn=turn=>Math.atan2(Math.sin(turn),Math.cos(turn));

  function pose() {
    return {center:target.clone(),span:span.clone().divideScalar(zoom),azimuth,elevation};
  }

  function flyTo(end,duration) {
    const start=pose();
    // Bake manual magnification into the starting frame before changing pivots.
    span.copy(start.span);
    zoom=1;
    flight={start,end,duration,time:performance.now()};
    hover(null);
    advanceFlight(flight.time);
    schedule();
  }

  function advanceFlight(now) {
    if(!flight)return;
    const {start,end,time,duration}=flight;
    const t=reduced.matches ? 1 : T.MathUtils.clamp((now-time)/duration,0,1);
    const ease=t*t*t*(t*(t*6-15)+10);
    target.lerpVectors(start.center,end.center,ease);
    // Log interpolation gives the zoom a steady perceived speed.
    span.set(start.span.x*(end.span.x/start.span.x)**ease,
             start.span.y*(end.span.y/start.span.y)**ease);
    azimuth=T.MathUtils.lerp(start.azimuth,end.azimuth,ease);
    elevation=T.MathUtils.lerp(start.elevation,end.elevation,ease);
    updateCamera();
    if(t<1)return;
    flight=null;
    if(lens)cores.set(true);
    if(inspected===4 && !system)queueMicrotask(()=>{if(inspected===4 && !system && !flight)onLaptop();});
  }

  function inspectBoard(index) {
    if(index===inspected){closeLens();return;}
    closeLens(false);
    system=false;
    if(!savedOverview)savedOverview=pose();
    inspected=index;
    resetButton.hidden=true;
    returnButton.hidden=false;
    const size=bounds[index].getSize(new T.Vector3());
    const diameter=Math.hypot(size.x,size.z);
    const end={center:bounds[index].getCenter(new T.Vector3()),
      span:new T.Vector2(diameter*.62,diameter*(index===4 ? .5 : .42)),
      azimuth:azimuth+shortTurn(INSPECT_AZIMUTH-azimuth),elevation:index===4 ? .5 : .82};
    aimShadow(end.center,diameter*.7);
    flyTo(end,1900);
  }

  function openSystem() {
    if(inspected!==4 || system)return;
    system=true;
    aimShadow(vec(-.5,0,.1),5.4);
    flyTo({center:SYSTEM.center.clone(),span:SYSTEM.span.clone(),elevation:SYSTEM.elevation,
      azimuth:azimuth+shortTurn(SYSTEM.azimuth-azimuth)},1600);
  }

  // Signals and labels that answer the control panel.
  function makeEffects() {
    const bead=(color,size)=>{
      const mesh=oval(scene,new T.MeshBasicMaterial({color}),0,0,0,size,size,size);
      mesh.visible=false;return mesh;
    };
    const samples=Array.from({length:32},()=>bead(0x2f7a52,.06));
    onTheme(on=>samples.forEach(mesh=>mesh.material.color.set(on ? 0x8fe0ae : 0x2f7a52)));
    const pulses=Array.from({length:4},(_,i)=>bead(0xc9711c,.125-i*.02));
    const [cx,cy,cz]=processor.chip;
    const glow=part(scene,new T.PlaneGeometry(.44,.44),new T.MeshBasicMaterial({color:0x8fe0ae,transparent:true,opacity:0,depthWrite:false}),cx+coords[2][0],cy,cz+coords[2][2]);
    glow.rotation.x=-Math.PI/2;
    const ripple=part(scene,new T.RingGeometry(.9,1,64),new T.MeshBasicMaterial({color:0xd07a22,transparent:true,opacity:0,depthTest:false,depthWrite:false}),headAmber[0],headAmber[1]+.05,headAmber[2]);
    ripple.rotation.x=-Math.PI/2;
    const labels=[["Monkey",0,1.15],["4 × RHD2132 · record",1,-1.65],["STM32 · decode",2,1.35],["RHS2116 · stimulate",3,.75]].map(([text,node,z])=>{
      const tag=document.createElement("span");
      tag.className="system-label";tag.textContent=text;tag.hidden=true;tag.setAttribute("aria-hidden","true");
      stage.append(tag);
      return {tag,point:vec(coords[node][0],.2,coords[node][2]+z)};
    });
    const place=(mesh,path,u)=>{
      const leg=u<.5?0:1;
      mesh.position.copy(routes[path[leg]].getPointAt(Math.min(1,(u-leg*.5)*2)));
      mesh.visible=true;
    };
    let activity={},flow=0,burst=null;
    return {
      set(next){activity=next;},
      fire(duration){if(!reduced.matches)burst={start:performance.now(),duration};},
      update(now,dt) {
        const live=system && !reduced.matches;
        flow=(flow+dt*.42)%1;
        samples.forEach((mesh,i)=>{
          mesh.visible=false;
          if(live && activity.record)place(mesh,recording[i%4],(flow+Math.floor(i/4)/8+(i%4)*.035)%1);
        });
        glow.material.opacity=system && activity.decode ? (reduced.matches ? .4 : .34+.24*Math.sin(now/130)) : 0;
        pulses.forEach(mesh=>{mesh.visible=false;});
        ripple.material.opacity=0;
        if(burst && live){
          const u=(now-burst.start)/burst.duration;
          pulses.forEach((mesh,i)=>{const v=u-i*.035;if(v>0 && v<1)place(mesh,[2,3],v);});
          const wave=u-1;
          if(wave>0){ripple.scale.setScalar(.25+wave*1.5);ripple.material.opacity=Math.max(0,.9-wave*1.5);}
          if(wave>.6)burst=null;
        }
        const settled=system && !flight;
        for(const {tag,point} of labels){
          tag.hidden=!settled;
          if(!settled)continue;
          const spot=point.clone().project(camera);
          tag.style.transform=`translate(${((spot.x+1)/2*stage.clientWidth).toFixed(1)}px,${((1-spot.y)/2*stage.clientHeight).toFixed(1)}px) translate(-50%,-50%)`;
        }
      },
    };
  }

  // Look straight down, with the board in one half and the magnifier in the other.
  function lensPose(){
    const center=bounds[2].getCenter(new T.Vector3());
    if(stage.clientWidth<560){center.z+=1.3;return {center,span:new T.Vector2(1.45,2.6),azimuth:0,elevation:1.5};}
    const half=Math.max(1.5,5.5*stage.clientHeight/Math.max(1,stage.clientWidth)/2);
    center.x+=half*stage.clientWidth/stage.clientHeight/2;
    return {center,span:new T.Vector2(.1,half),azimuth:0,elevation:1.5};
  }
  const toolbar=demo.querySelector(".scene-toolbar"),outer=demo.querySelector(".neural-stage");
  function openLens(){
    if(inspected!==2 || lens || flight)return;
    boardPose=pose(); lens=true;
    pointAtChip(false); toolbar.hidden=true; outer.classList.add("is-lens");
    const end=lensPose();
    end.azimuth=azimuth+shortTurn(-azimuth);
    flyTo(end,1300);
  }
  function closeLens(back=true){
    if(!lens)return;
    lens=false; cores.set(false);
    toolbar.hidden=false; outer.classList.remove("is-lens");
    if(!back)return;
    boardPose.azimuth=azimuth+shortTurn(boardPose.azimuth-azimuth);
    flyTo(boardPose,1100);
  }

  function returnToOverview() {
    if(inspected===null)return;
    closeLens(false);
    const end=savedOverview;
    // Follow the shorter arc even after several revolutions around a board.
    end.azimuth=azimuth+shortTurn(end.azimuth-azimuth);
    inspected=null; system=false;
    returnButton.hidden=true;
    resetButton.hidden=false;
    aimShadow(vec(1.2,0,.1),6.9);
    flyTo(end,1500);
  }

  function updateCamera() {
    const aspect=stage.clientWidth/Math.max(1,stage.clientHeight);
    const half=Math.max(span.y,span.x/aspect)/zoom;
    camera.left=-half*aspect; camera.right=half*aspect; camera.top=half; camera.bottom=-half;
    camera.position.set(target.x+14*Math.sin(azimuth)*Math.cos(elevation),target.y+14*Math.sin(elevation),target.z+14*Math.cos(azimuth)*Math.cos(elevation));
    camera.lookAt(target); camera.updateProjectionMatrix();
    fill.position.copy(camera.position).add(vec(-3,0,2)); fill.target.position.copy(target);
    fill.intensity=2.3*(1-T.MathUtils.smoothstep(elevation,-.25,.2));
  }
  function render(now) {
    frame=0;
    if (!visible || document.hidden || !demo.closest("details").open) { last=0; return; }
    advanceFlight(now);
    if(!flight && inspected===null)savedOverview=null;
    const dt=last ? Math.min(now-last,64)/1000 : 1/60;
    shadeHover(dt); fadeOthers(last ? Math.min(now-last,250)/1000 : 1/60);
    // Seen from below, the floor would cover the board.
    const above=T.MathUtils.smoothstep(elevation,-.06,.06);
    floor.material.opacity=.65*above; floor.visible=above>0;
    const signal=advanceSignal(last ? Math.min(now-last,64) : 0),{route,t}=signal ?? {route:0,t:0};
    last=now;
    pulse.material.color.set(route===2 || route===3 ? (dark ? 0xf0a85c : 0xb87236) : dark ? 0x9be8b8 : 0x325e46);
    pulse.position.copy(routes[route].getPointAt(t));
    pulse.position.y+=leadLift(route,t);
    pulse.scale.setScalar(route>3 ? .055 : route<2 ? .07 : .095);
    pulse.visible=!system && signal!==null;
    echoes.forEach((mesh,i)=>{
      mesh.visible=pulse.visible && route<2; mesh.scale.copy(pulse.scale);
      if(!mesh.visible)return;
      mesh.position.copy(routes[recording[i+1][route]].getPointAt(t)); mesh.position.y+=leadLift(route,t);
    });
    effects.update(now,dt);
    const settling=liftChip(now,dt);
    if(lens)cores.aim(chipCorners.map(corner=>{
      const p=corner.clone().project(camera);
      return [(p.x+1)/2*stage.clientWidth,(1-p.y)/2*stage.clientHeight];
    }));
    cores.update(dt,reduced.matches);
    renderer.render(scene,camera);
    if (!reduced.matches || flight || settling) schedule();
  }
  let dark=false;
  onTheme(on=>{
    dark=on;
    scene.background.set(on ? 0x171717 : 0xf3f3f3);
    floor.material.color.set(on ? 0x363636 : 0xffffff);
    ground.material.color.set(on ? 0x000000 : 0x2b3a27); ground.material.opacity=on ? .5 : .26;
    schedule();
  });
  function schedule() { if (!frame) frame=requestAnimationFrame(render); }
  function setStep(i) {
    returnToOverview();
    step=i; phase=0; schedule();
  }
  function inspect(node) {
    step=node+1; phase=0; inspectBoard(node); schedule();
  }
  new ResizeObserver(()=>{
    if (!stage.clientWidth || !stage.clientHeight) return;
    renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    if(lens){
      const end=lensPose();
      if(flight){flight.end.center.copy(end.center);flight.end.span.copy(end.span);}
      else{target.copy(end.center);span.copy(end.span);}
    }
    updateCamera();
    // Resizing clears the canvas, so repaint before the browser shows it.
    renderer.render(scene,camera); schedule();
  }).observe(stage);
  new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; last=0; schedule(); }).observe(stage);
  document.addEventListener("visibilitychange",schedule);
  demo.closest("details").addEventListener("toggle",schedule);
  reduced.addEventListener("change",schedule);
  const clamp=T.MathUtils.clamp;
  function rotate(dx,dy) {
    if(lens)return;
    const delta=-dx*.008;
    const pitch=dy*.007;
    const lowest=inspected===null ? .22 : -1.2;
    azimuth+=delta; elevation=clamp(elevation+pitch,lowest,1.42);
    if(flight){
      for(const p of [flight.start,flight.end]){
        p.azimuth+=delta; p.elevation=clamp(p.elevation+pitch,p===flight.end ? lowest : -1.2,1.42);
      }
    }
    updateCamera(); schedule();
  }
  function changeView(action) {
    if(action==="return" && lens){closeLens();canvas.focus({preventScroll:true});return;}
    if(action==="return"){
      choose(-1);
      canvas.focus({preventScroll:true});
      return;
    }
    if (action==="reset") {
      flight=null; savedOverview=null; target.copy(overviewCenter);
      span.set(...OVERVIEW_SPAN); azimuth=.12; elevation=.66; zoom=1;
    }
    else zoom=clamp(zoom*(action==="closer" ? 1.2 : 1/1.2),.76,inspected===null ? 2.1 : 3.4);
    hover(null); updateCamera(); schedule();
  }
  demo.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>changeView(b.dataset.view)));
  canvas.addEventListener("keydown",e=>{
    const delta={ArrowLeft:[18,0],ArrowRight:[-18,0],ArrowUp:[0,12],ArrowDown:[0,-12]}[e.key];
    if(delta){e.preventDefault();rotate(...delta);}
    if(inspected===2 && (e.key==="Enter" || e.key===" ")){e.preventDefault();lens ? closeLens() : openLens();}
  });
  demo.addEventListener("keydown",e=>{
    if(e.key==="Escape" && inspected!==null){e.preventDefault();changeView("return");}
  });
  const ray=new T.Raycaster();
  function pick(e){
    if(flight || inspected!==null)return null;
    const r=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
    const hit=ray.intersectObjects(nodes,true)[0];
    if(hit){
      let object=hit.object;
      while(!nodes.includes(object))object=object.parent;
      return nodes.indexOf(object);
    }
    // Keep the original footprint interactive while the model is raised.
    if(hovered!==null){
      ray.ray.origin.y+=nodes[hovered].position.y;
      if(ray.intersectObject(nodes[hovered],true).length)return hovered;
    }
    return null;
  }
  function overChip(e){
    if(flight || inspected!==2)return false;
    const r=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
    return ray.intersectObject(chipTarget,false).length>0;
  }
  let drag;
  canvas.addEventListener("pointerdown",e=>{
    if (!e.isPrimary || e.button!==0) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0}; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!drag){
      if(e.pointerType!=="touch"){hover(pick(e)); if(inspected===2)pointAtChip(overChip(e));}
      return;
    }
    if(drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.distance+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;
    if(drag.distance>=5){hover(null);rotate(dx,dy);}
  });
  canvas.addEventListener("pointerup",e=>{
    if(drag?.id!==e.pointerId)return;
    if(drag.distance<5){
      if(overChip(e)){lens ? closeLens() : openLens();drag=null;return;}
      const index=pick(e);
      if(index!==null)choose(index);
      if(e.pointerType!=="touch")hover(inspected===null ? index : null);
    }
    drag=null;
  });
  canvas.addEventListener("pointerleave",e=>{hover(null);pointAtChip(false);});
  canvas.addEventListener("pointercancel",()=>{drag=null;hover(null);});
  canvas.addEventListener("lostpointercapture",()=>{drag=null;});
  demo.closest("details").addEventListener("toggle",()=>{if(!demo.closest("details").open)hover(null);});
  updateCamera(); setStep(0);
  return {setStep,inspect,openSystem,
    setActivity(next){effects.set(next);schedule();},
    stimulate(duration){effects.fire(duration);schedule();}};
}
