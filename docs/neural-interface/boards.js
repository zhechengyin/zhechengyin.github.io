import * as T from "./vendor/three.module.min.js";

// Layouts follow product photos: the Intan 32-channel RHD and 16-channel RHS
// headstages, and the custom STM32H747 board in Fig. 2 of the paper.
// Component positions are photo pixels, converted to scene units by each layout.
const THICK=.062;
const palettes={
  RHD2132:{ mask:"#1c3150", copper:"#294669", edge:0x9a8a5c },
  RHS2116:{ mask:"#7c2126", copper:"#963237", edge:0xb08a55 },
  STM32H747:{ mask:"#1f5a41", copper:"#2f7355", edge:0x8f9a62 },
};
const inks={ gold:"#d6ad55", tin:"#c9cccb", silk:"#eef0e8" };
// Green stores roughness and blue stores metalness, as the standard material expects.
const finishes={ mask:"rgb(0,118,10)", copper:"rgb(0,108,30)", gold:"rgb(0,82,225)", tin:"rgb(0,96,215)", silk:"rgb(0,200,0)" };

function roundedRect(w,h,r) {
  const x=w/2,y=h/2,shape=new T.Shape();
  shape.moveTo(-x+r,-y); shape.lineTo(x-r,-y); shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r); shape.quadraticCurveTo(x,y,x-r,y);
  shape.lineTo(-x+r,y); shape.quadraticCurveTo(-x,y,-x,y-r);
  shape.lineTo(-x,-y+r); shape.quadraticCurveTo(-x,-y,-x+r,-y);
  return shape;
}

// A box with softened edges, so that packages catch a highlight.
export function softBox(w,h,d,radius=.012,bevel=.007) {
  const geometry=new T.ExtrudeGeometry(roundedRect(w-bevel*2,d-bevel*2,radius),
    {depth:h-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:5});
  geometry.rotateX(-Math.PI/2); geometry.center();
  return geometry;
}

function makeTexture(canvas,color) {
  const texture=new T.CanvasTexture(canvas);
  if(color)texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=8;
  return texture;
}

function label(lines,width,depth,{color="#d9dcd6",dot=false,turn=0}={}) {
  const canvas=document.createElement("canvas");
  const long=512;
  canvas.width=width>=depth?long:Math.round(long*width/depth);
  canvas.height=width>=depth?Math.round(long*depth/width):long;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle=color;
  if(dot){ctx.beginPath();ctx.arc(canvas.width*.09,canvas.height*.91,canvas.width*.03,0,Math.PI*2);ctx.fill();}
  ctx.translate(canvas.width/2,canvas.height/2); ctx.rotate(turn);
  const across=turn?canvas.height:canvas.width,down=turn?canvas.width:canvas.height;
  ctx.textAlign="center"; ctx.textBaseline="middle";
  lines.forEach(([text,size,y])=>{
    ctx.font=`600 ${size*down}px "Helvetica Neue",Arial,sans-serif`;
    ctx.fillText(text,0,y*down,across*.88);
  });
  return makeTexture(canvas,true);
}

class Builder {
  constructor(group,name,{width,depth,base,cut=.03,cutLeft=cut,holes=[]}) {
    Object.assign(this,{group,name,width,depth,base,holes});
    this.top=base+THICK;
    this.palette=palettes[name];
    this.batches=new Map();
    this.art={"1":[], "-1":[]};
    const metal=(color,roughness)=>new T.MeshStandardMaterial({color,roughness,metalness:.88});
    const matte=(color,roughness=.7)=>new T.MeshStandardMaterial({color,roughness,metalness:0});
    this.surfaces={
      tin:metal(0xc6cacb,.34), gold:metal(0xd9ae52,.3), steel:metal(0xd2d5d6,.24),
      package:matte(0x1d1f22,.52), plastic:matte(0x17191b,.62), resistor:matte(0x202225,.4),
      ceramic:matte(0xb08c66,.55), cream:matte(0xe6dfc6,.5), tantalum:matte(0xd29b2e,.5),
      white:matte(0xe4e6e1,.45), inductor:matte(0x44474a,.6), button:matte(0xf0efe8,.5),
      edge:matte(this.palette.edge,.75), stand:matte(0xd5d9cf,.9),
      epoxy:new T.MeshStandardMaterial({color:0x2c6b2f,roughness:.16,metalness:0}),
    };
    // Outline order: front-right, back-right, back-left, front-left, with 45 degree cuts.
    const x=width/2,z=depth/2,c=cut,l=cutLeft;
    this.outline=[[x-c,z],[x,z-c],[x,-z+c],[x-c,-z],[-x+l,-z],[-x,-z+l],[-x,z-l],[-x+l,z]];
    const shape=new T.Shape(this.outline.map(([px,pz])=>new T.Vector2(px,-pz)));
    for(const [hx,hz,r] of holes)shape.holes.push(new T.Path().absarc(hx,-hz,r,0,Math.PI*2,true));
    const laminate=new T.ExtrudeGeometry(shape,{depth:THICK,bevelEnabled:false,curveSegments:24});
    laminate.rotateX(-Math.PI/2);
    this.mesh(laminate,"edge",0,base,0);
  }
  mesh(geometry,finish,x,y,z) {
    const mesh=new T.Mesh(geometry,this.surfaces[finish]);
    mesh.position.set(x,y,z); this.group.add(mesh);
    return mesh;
  }
  level(height,side) { return side>0?this.top+height:this.base-height; }
  // Repeated leads and passives are batched by finish.
  block(finish,x,height,z,w,h,d,side=1) {
    if(!this.batches.has(finish))this.batches.set(finish,[]);
    const matrix=new T.Matrix4().makeScale(w,h,d);
    matrix.setPosition(x,this.level(height,side),z);
    this.batches.get(finish).push(matrix);
  }
  soft(finish,x,height,z,w,h,d,side=1,radius,bevel) {
    return this.mesh(softBox(w,h,d,radius,bevel),finish,x,this.level(height,side),z);
  }
  draw(side,paint) { this.art[side].push(paint); }
  pad(kind,x,z,w,d,side=1) {
    this.draw(side,(ctx,ink)=>{ctx.fillStyle=ink(kind);ctx.fillRect(x-w/2,z-d/2,w,d);});
  }
  via(x,z,r,side=1) {
    this.draw(side,(ctx,ink)=>{
      ctx.fillStyle=ink("gold");ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=ink("mask");ctx.beginPath();ctx.arc(x,z,r*.48,0,Math.PI*2);ctx.fill();
    });
  }
  trace(points,width=.006,side=1) {
    this.art[side].unshift((ctx,ink)=>{
      ctx.strokeStyle=ink("copper");ctx.lineWidth=width;ctx.lineJoin="round";ctx.beginPath();
      points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.stroke();
    });
  }
  // A run with one diagonal section in the middle.
  link(a,b,width,side) {
    const run=Math.min(Math.abs(b[1]-a[1]),Math.abs(b[0]-a[0]))/2*Math.sign(b[0]-a[0]);
    const middle=(a[0]+b[0])/2;
    this.trace([a,[middle-run,a[1]],[middle+run,b[1]],b],width,side);
  }
  silk(text,x,z,size=.05,side=1,turn=0,align="center") {
    this.draw(side,(ctx,ink)=>{
      ctx.save();ctx.translate(x,z);ctx.rotate(turn);ctx.fillStyle=ink("silk");
      // Tiny font sizes round to zero in some browsers, so scale a large one down.
      ctx.scale(size/100,size/100);ctx.font='600 100px "Helvetica Neue",Arial,sans-serif';
      ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(text,0,0);ctx.restore();
    });
  }
  frame(x,z,w,d,side=1) {
    this.draw(side,(ctx,ink)=>{ctx.strokeStyle=ink("silk");ctx.lineWidth=.005;ctx.strokeRect(x-w/2,z-d/2,w,d);});
  }
  passive(kind,x,z,axis="x",length=.085,side=1) {
    const breadth=length*.52,h=kind==="resistor"?length*.27:length*.46;
    const size=(along,across)=>axis==="x"?[along,h,across]:[across,h,along];
    this.block(kind,x,h/2+.004,z,...size(length*.62,breadth*.96),side);
    for(const sign of [-1,1]){
      const shift=sign*length*.41;
      const px=axis==="x"?x+shift:x,pz=axis==="z"?z+shift:z;
      const [w,,d]=size(length*.2,breadth);
      this.block("tin",px,h/2+.005,pz,w,h+.004,d,side);
      this.pad("tin",px,pz,w*1.5,d*1.25,side);
    }
    const [w,,d]=size(length*1.48,breadth*1.7);
    this.frame(x,z,w,d,side);
  }
  // Gull-wing leads on two sides (or four), with a riser and a foot each.
  leads(x,z,w,d,count,axis,{pitch,height=.05,side=1,thin=.013}={}) {
    const span=axis==="x"?d:w,edge=(axis==="x"?w:d)/2;
    const gap=pitch||span*.92/count;
    for(const sign of [-1,1])for(let i=0;i<count;i++){
      const slide=(i-(count-1)/2)*gap;
      const at=(out)=>axis==="x"?[x+sign*(edge+out),z+slide]:[x+slide,z+sign*(edge+out)];
      const size=(along,h)=>axis==="x"?[along,h,thin]:[thin,h,along];
      const [ax,az]=at(.009),[bx,bz]=at(.02),[cx,cz]=at(.034);
      this.block("tin",ax,height,az,...size(.02,.008),side);
      this.block("tin",bx,height/2+.002,bz,...size(.008,height),side);
      this.block("tin",cx,.007,cz,...size(.032,.008),side);
      const [pw,,pd]=size(.044,0);
      this.pad("tin",cx,cz,pw+(axis==="x"?0:.004),pd+(axis==="x"?.004:0),side);
    }
  }
  // Leadless package: tinned terminals show at the package edge.
  leadless(x,z,size,count,side=1) {
    for(const sign of [-1,1])for(let i=0;i<count;i++){
      const slide=(i-(count-1)/2)*size*.88/count,width=size*.46/count;
      this.block("tin",x+sign*(size/2+.006),.009,z+slide,.026,.018,width,side);
      this.block("tin",x+slide,.009,z+sign*(size/2+.006),width,.018,.026,side);
      this.pad("gold",x+sign*(size/2+.018),z*side+slide,.034,width,side);
      this.pad("gold",x+slide,z*side+sign*(size/2+.018),width,.034,side);
    }
  }
  chip(x,z,w,d,h,lines,options={}) {
    const side=options.side||1;
    const body=this.soft("package",x,h/2+.006,z,w,h,d,side,.008,.008);
    if(!lines)return [body];
    const map=label(lines,w*.92,d*.92,options);
    const mark=new T.Mesh(new T.PlaneGeometry(w*.92,d*.92),
      new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.8}));
    mark.rotation.x=-side*Math.PI/2; mark.position.set(x,this.level(h+.0085,side),z);
    mark.userData.flat=true; this.group.add(mark);
    return [body,mark];
  }
  stand(points) {
    for(const [x,z] of points){
      const post=new T.Mesh(new T.CylinderGeometry(.03,.042,this.base,20),this.surfaces.stand);
      post.position.set(x,this.base/2,z); this.group.add(post);
    }
  }
  // Artwork for the underside is drawn as seen from below, so its z axis is reversed.
  face(side,resolution) {
    const {width,depth}=this,colors={...inks,...this.palette};
    const canvases=[resolution,resolution/2].map((pixels,pass)=>{
      const canvas=document.createElement("canvas");
      canvas.width=pixels;canvas.height=Math.round(pixels*depth/width);
      const ctx=canvas.getContext("2d"),scale=pixels/width;
      ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
      const ink=kind=>pass?finishes[kind]:colors[kind];
      const flip=side;
      ctx.fillStyle=ink("mask");ctx.beginPath();
      this.outline.forEach(([x,z],i)=>i?ctx.lineTo(x,z*flip):ctx.moveTo(x,z*flip));ctx.closePath();ctx.fill();
      this.art[side].forEach(paint=>paint(ctx,ink));
      ctx.globalCompositeOperation="destination-out";
      for(const [x,z,r] of this.holes){ctx.beginPath();ctx.arc(x,z*flip,r,0,Math.PI*2);ctx.fill();}
      return canvas;
    });
    const surface=makeTexture(canvases[1],false);
    const plane=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshStandardMaterial({
      map:makeTexture(canvases[0],true),roughnessMap:surface,metalnessMap:surface,roughness:1,metalness:1,alphaTest:.5}));
    plane.rotation.x=-side*Math.PI/2; plane.position.y=this.level(.0015,side);
    plane.userData.flat=true; this.group.add(plane);
  }
  finish(resolution) {
    this.face(1,resolution);this.face(-1,1024);
    const unit=new T.BoxGeometry(1,1,1);
    for(const [finish,matrices] of this.batches){
      const mesh=new T.InstancedMesh(unit,this.surfaces[finish],matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      this.group.add(mesh);
    }
    this.group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.castShadow=!mesh.userData.flat; mesh.receiveShadow=true;
    });
  }
}

function headstage(group,name) {
  const stim=name==="RHS2116";
  const k=stim?.004456:.00412, cx=stim?590:596, cy=stim?456:462;
  // The photo is turned half a revolution so the electrodes face the monkey.
  const at=(px,py)=>[-(px-cx)*k,-(py-cy)*k];
  const width=(stim?386:432)*k, depth=(stim?200:255)*k;
  const hole=stim?null:at(438,543);
  const b=new Builder(group,name,{width,depth,base:.30,cut:.012,cutLeft:stim?.09:.05,holes:hole?[[...hole,.088]]:[]});

  const [chipX,chipZ]=stim?at(606,452):at(613,456);
  const size=stim?.5:.58, perSide=stim?11:14;
  b.leadless(chipX,chipZ,size,perSide);
  b.chip(chipX,chipZ,size,size,.066,
    [["intan",.23,-.2],[name,.165,.04],[stim?"V1013":"V1112",.12,.24]],{dot:true});

  // Electrode connector: two rows of contacts straddle the edge of the board.
  const rows=stim?9:18, pitch=stim?.054:.0485;
  const [bodyX,bodyZ]=stim?at(762,451):at(782,451);
  const bodyW=stim?.18:.235,bodyD=rows*pitch+(stim?.05:.10);
  const mid=-THICK/2;
  b.soft("cream",bodyX,mid,bodyZ,bodyW,.215,bodyD,1,.012,.01);
  const mark=label([[stim?"1536":"OMNETICS  1251",stim?.62:.6,0]],bodyW*.8,bodyD*.92,{color:"#25272a",turn:-Math.PI/2});
  const print=new T.Mesh(new T.PlaneGeometry(bodyW*.8,bodyD*.92),new T.MeshStandardMaterial({map:mark,transparent:true,depthWrite:false,roughness:.8}));
  print.rotation.x=-Math.PI/2;print.position.set(bodyX,b.level(mid+.1095,1),bodyZ);print.userData.flat=true;group.add(print);
  const face=bodyX-bodyW/2, back=bodyX+bodyW/2;
  const pads=[];
  for(let i=0;i<rows;i++){
    const z=bodyZ+(i-(rows-1)/2)*pitch;
    for(const row of [-1,1])b.block("gold",face-.055,mid+row*.036,z,.13,.021,.021);
    for(const side of [-1,1]){
      b.block("tin",back+.05,.012,z,.12,.013,.015,side);
      b.pad("tin",back+.085,z,.075,.026,side);
    }
    pads.push([back+.12,z]);
  }
  for(const sign of [-1,1]){
    const post=b.mesh(new T.CylinderGeometry(.017,.017,.22,14),"steel",face-.085,b.level(mid,1),bodyZ+sign*(rows*pitch/2+.014));
    post.rotation.z=Math.PI/2;
  }
  // Fan the electrode traces into the amplifier.
  const pin=(sign,i)=>[chipX+sign*(size/2+.03),chipZ+(i-(perSide-1)/2)*size*.88/perSide];
  pads.forEach((pad,i)=>{
    const slot=stim?i+1:i-2;
    if(slot>=0 && slot<perSide)b.link(pad,pin(-1,slot),.007);
    else{
      const edge=slot<0?-1:1;
      const x=chipX-size*(.36-(slot<0?-slot-1:slot-perSide)*.12);
      b.trace([pad,[pad[0]+.04,pad[1]],[x-.05,chipZ+edge*(size/2+.075)],[x,chipZ+edge*(size/2+.03)]],.007);
    }
  });

  // Digital connector, with exposed contacts at the outer edge.
  const contacts=stim?8:6,[spiX,spiZ]=stim?at(445,464):at(430,442);
  const spiD=stim?.45:.36,spiW=.18;
  b.soft("cream",spiX,.075,spiZ,spiW,.14,spiD,1,.01,.008);
  const outer=spiX+spiW/2;
  b.block("cream",outer+.055,.022,spiZ,.12,.034,spiD-.01);
  for(let i=0;i<contacts;i++){
    const z=spiZ+(i-(contacts-1)/2)*(spiD*.86/contacts);
    b.block("gold",outer+.055,.046,z,.118,.018,.024);
    b.block("tin",spiX-spiW/2-.045,.012,z,.10,.013,.016);
    b.pad("tin",spiX-spiW/2-.075,z,.06,.028);
    b.link([spiX-spiW/2-.10,z],pin(1,i+(stim?1:4)),.007);
  }

  const passives=stim
    ? [["ceramic",475,374],["ceramic",517,374],["ceramic",528,527],["resistor",600,537],["resistor",440,527],["resistor",738,372],["resistor",524,437,"z"],["resistor",524,470,"z"]]
    : [["resistor",459,357],["resistor",460,386],["ceramic",497,505,"z"],["ceramic",505,557,"z"],["ceramic",551,569],["resistor",672,347]];
  for(const [kind,px,py,axis] of passives)b.passive(kind,...at(px,py),axis,.082);
  const vias=stim?[[428,380],[687,384],[689,523]]:[[500,354],[535,352],[570,352],[408,372],[596,565],[690,563]];
  for(const [px,py] of vias)b.via(...at(px,py),stim?.04:.044);
  const specks=stim?[[540,370],[580,384],[590,384],[600,384],[494,386],[548,538],[616,528],[680,410],[680,424]]
    :[[600,368],[613,366],[626,370],[642,362],[654,372],[523,480],[523,568],[560,543],[640,543],[652,551],[702,480],[702,430]];
  for(const [px,py] of specks)b.via(...at(px,py),.014);
  const words=stim?[["VDD",430,366,.05],["C3",478,391,.036],["C4",550,374,.036],["GND",652,380,.052],["REF",724,524,.055],["C2",524,509,.036],["R5",572,538,.045],["Intan Technologies",664,364,.038],["intantech.com",672,546,.038]]
    :[["GND",608,350,.052],["R0",707,342,.044],["R2",430,358,.042],["R1",430,388,.042],["DO",392,350,.045],["VDD",633,566,.056],["REF",726,564,.056],["C2",524,556,.036],["R3",518,505,.036],["Intan Technologies",606,583,.034]];
  for(const [text,px,py,textSize] of words)b.silk(text,...at(px,py),textSize);

  if(stim){
    for(const [px,py] of [[573,367],[515,404],[484,528]])b.block("tin",...(([x,z])=>[x,.007,z])(at(px,py)),.075,.014,.055);
    // Protective coating over the exposed connector leads.
    for(const [px,py,w,d] of [[716,451,.105,.27],[485,465,.082,.235]]){
      const [x,z]=at(px,py);
      const coat=b.mesh(new T.SphereGeometry(1,32,16),"epoxy",x,b.level(0,1),z);
      coat.scale.set(w,.046,d);
    }
  } else {
    b.draw(1,(ctx,ink)=>{
      const [x,z]=hole;
      ctx.fillStyle=ink("gold");ctx.beginPath();ctx.arc(x,z,.155,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=ink("silk");ctx.lineWidth=.006;ctx.beginPath();ctx.arc(x,z,.182,0,Math.PI*2);ctx.stroke();
    });
    b.draw(-1,(ctx,ink)=>{ctx.fillStyle=ink("gold");ctx.beginPath();ctx.arc(hole[0],-hole[1],.155,0,Math.PI*2);ctx.fill();});
  }
  b.silk(stim?"RHS  STIM / RECORD":"RHD  RECORD",.12,0,.075,-1);
  pads.forEach(([x,z])=>b.trace([[x,-z],[x+.12,-z*.8],[x+.5+Math.abs(z)*.4,-z*.8]],.006,-1));
  const px=width/2-.11,pz=depth/2-.075;
  b.stand([[px,-pz],[px,pz],[-px+.2,-pz],[-px+.2,pz]]);
  b.finish(1536);
  return {electrode:[face-.12,b.level(mid,1),bodyZ],digital:[outer+.10,b.level(.055,1),spiZ]};
}

function usbShell(b,x,z,wide,high,long,round) {
  const wall=.012,outer=roundedRect(wide,high,round);
  outer.holes.push(new T.Path(roundedRect(wide-wall*2,high-wall*2,Math.max(.004,round-wall)).getPoints(8).reverse()));
  const tube=new T.ExtrudeGeometry(outer,{depth:long,bevelEnabled:false,curveSegments:8});
  tube.rotateY(Math.PI/2);tube.translate(-long/2,0,0);
  const y=high/2+.008;
  b.mesh(tube,"steel",x,b.level(y,1),z);
  b.block("plastic",x-long*.28,y,z,long*.4,high-wall*2,wide-wall*3);
  b.block("plastic",x+long*.08,y,z,long*.68,high*.2,wide*.66);
  for(let i=0;i<6;i++)b.block("gold",x+long*.24,y+high*.11,z+(i-2.5)*wide*.095,long*.3,.004,wide*.045);
  for(const sign of [-1,1])for(const shift of [-.26,.16]){
    b.block("steel",x+long*shift,.012,z+sign*(wide/2+.012),long*.17,.024,.034);
    b.pad("tin",x+long*shift,z+sign*(wide/2+.014),long*.24,.055);
  }
  for(let i=0;i<8;i++)b.block("tin",x-long/2-.012,.008,z+(i-3.5)*wide*.09,.036,.012,.011);
  return [x+long/2,b.level(y,1),z];
}

function controller(group,name) {
  const k=.00424;
  // The top of the photo faces left, which puts both headstage links on the near edge.
  const at=(px,py)=>[(py-456.5)*k,-(px-636.5)*k];
  const width=519*k,depth=487*k;
  const b=new Builder(group,name,{width,depth,base:.36,cut:.02});

  const [mx,mz]=at(593,487);
  // Solder pads, visible once the package lifts off.
  for(let i=0;i<13;i++)for(let j=0;j<13;j++)b.pad("gold",mx+(i-6)*.031,mz+(j-6)*.031,.016,.016);
  const chipParts=b.chip(mx,mz,.44,.44,.062,[["STM32",.2,-.17],["H747XIH6",.13,.04],["ARM  M7 + M4",.082,.22]],{dot:true});
  b.frame(mx,mz,.472,.472);
  for(let i=0;i<17;i++)for(const sign of [-1,1])for(let ring=0;ring<2;ring++){
    b.via(mx+(i-8)*.03,mz+sign*(.262+ring*.03),.008);
  }
  const [rx,rz]=at(731,486);
  b.leads(rx,rz,.68,.33,27,"z",{height:.055,thin:.011});
  b.chip(rx,rz,.68,.33,.075,[["SDRAM",.3,-.12],["256 Mbit",.2,.2]],{dot:true});
  for(let i=0;i<22;i++)b.link([mx-.2+i*.019,mz-.22],[rx-.28+i*.0252,rz+.21],.005);
  // Length-matched memory lines.
  for(let i=0;i<6;i++){
    const points=[],x=rx+.36+i*.017;
    for(let j=0;j<9;j++)points.push([x+(j%2?.0:.012),rz-.10+j*.038]);
    b.trace(points,.0045);
  }

  [485,561,634,708,782].forEach((px,i)=>{
    const [x,z]=at(px,320);
    b.leads(x,z,.185,.18,8,"x",{height:.036});
    b.chip(x,z,.185,.18,.05,[["LVDT41",.2,0]],{dot:true});
    b.silk(`U70${i+1}`,x-.16,z+.05,.034,1,-Math.PI/2);
    for(let j=0;j<6;j++){
      b.link([x+.135,z+(j-2.5)*.02],[mx-.24,mz+(i-2)*.082+(j-2.5)*.012],.005);
      b.link([x-.135,z+(j-2.5)*.02],[x-.42,z+(j-2.5)*.024],.005);
    }
    b.passive("ceramic",...at(px+20,362),"z",.05);
    b.passive("ceramic",...at(px+36,304),"x",.05);
    for(let j=0;j<4;j++)b.passive("resistor",...at(px-12+j*13,217),"x",.046);
    b.silk(`SPI${i+1}`,...at(px+8,240),.045,1,-Math.PI/2);
  });

  const [fx,fz]=at(483,537);
  b.leads(fx,fz,.2,.155,4,"x",{pitch:.037,height:.04,thin:.017});
  b.chip(fx,fz,.2,.155,.06,[["FLASH",.26,-.12],["128 Mbit",.17,.2]],{dot:true});
  const [ux,uz]=at(570,603);
  b.leads(ux,uz,.15,.15,8,"x",{height:.025,thin:.009});b.leads(ux,uz,.15,.15,8,"z",{height:.025,thin:.009});
  b.chip(ux,uz,.15,.15,.04,[["USB3300",.19,0]],{dot:true});
  for(let i=0;i<8;i++)b.link([mx+.24,mz+.02+i*.016],[ux-.11,uz-.055+i*.016],.005);
  for(const shift of [-.014,.014])b.trace([[ux+.11,uz+shift],[ux+.24,uz+shift]],.008);

  // Oscillators, regulator, protection diodes and bulk capacitors.
  const lid=(px,py,w,d,h,finish)=>{const [x,z]=at(px,py);b.pad("tin",x,z,w+.02,d+.02);b.soft(finish,x,h/2+.004,z,w,h,d,1,.006,.005);};
  lid(490,486,.105,.082,.032,"steel");lid(497,451,.09,.05,.03,"package");
  lid(490,652,.15,.145,.05,"steel");lid(498,603,.155,.095,.06,"package");
  lid(672,640,.16,.08,.055,"package");lid(797,602,.165,.10,.065,"package");
  const [vx,vz]=at(742,603);
  b.pad("tin",vx,vz-.105,.12,.07);b.block("tin",vx,.012,vz-.10,.11,.016,.07);
  b.soft("package",vx,.044,vz,.2,.076,.125,1,.008,.008);
  for(const shift of [-.07,0,.07]){b.block("tin",vx+shift,.012,vz+.085,.026,.016,.06);b.pad("tin",vx+shift,vz+.095,.034,.05);}
  for(const [px,py] of [[719,650],[797,653]]){
    const [x,z]=at(px,py);
    b.soft("tantalum",x,.034,z,.115,.058,.062,1,.006,.005);
    for(const sign of [-1,1])b.block("tin",x+sign*.063,.018,z,.014,.034,.044);
    b.block("package",x-.04,.0635,z,.012,.001,.056);
  }
  const small=[[540,650],[553,650],[566,650],[579,650],[530,590],[530,606],[530,622],[610,590],[610,606],[516,535],[528,535],
    [455,625],[455,641],[455,657],[480,442],[480,462],[648,598],[690,650],[741,650],[756,650],[768,640],[660,425],[668,440],[525,440],[660,520],[660,535],[825,318]];
  small.forEach(([px,py],i)=>b.passive(i%3?"ceramic":"resistor",...at(px,py),i%4===1?"z":"x",.054));

  for(const px of [484,788]){
    const [x,z]=at(px,691);
    b.soft("steel",x,.034,z,.12,.058,.165,1,.012,.006);
    b.mesh(softBox(.055,.034,.09,.024,.005),"button",x,b.level(.075,1),z);
    for(const sign of [-1,1]){b.block("tin",x,.009,z+sign*.105,.05,.014,.05);b.pad("tin",x,z+sign*.115,.065,.06);}
  }
  b.silk("BOOT0",...at(484,708),.034,1,-Math.PI/2);b.silk("RESET",...at(788,708),.034,1,-Math.PI/2);
  const typeC=usbShell(b,...at(580,694),.262,.10,.25,.045);
  const micro=usbShell(b,...at(674,699),.225,.085,.2,.018);
  b.silk("USB1",...at(630,707),.034,1,-Math.PI/2);b.silk("USB2",...at(722,707),.034,1,-Math.PI/2);

  // Pin headers: one moulded segment and one gold post per position.
  const post=(px,py)=>{
    const [x,z]=at(px,py);
    b.block("plastic",x,.034,z,.073,.066,.066);
    b.block("gold",x,.13,z,.019,.15,.019);b.block("gold",x,-THICK-.018,z,.019,.04,.019);
    b.via(x,-z,.033,-1);
  };
  for(const column of [411,428,846,863])for(let i=0;i<20;i++)post(column,343+i*18.7);
  for(let i=0;i<5;i++)post(404,210+i*19);
  for(let i=0;i<2;i++)for(const px of [850,867])post(px,264+i*18);
  for(let i=0;i<4;i++)post(614+i*18.7,386);
  ["CLK","DIO","GND","3V3"].forEach((text,i)=>b.silk(text,...at(614+i*18.7,407),.028,1,0));
  b.silk("STLINK",...at(642,371),.036,1,-Math.PI/2);
  ["VSTIM−","VSTIM+","PGND","PGND","5V"].forEach((text,i)=>b.silk(text,...at(417,210+i*19),.03,1,-Math.PI/2,"left"));
  b.silk("3V3_EXT",...at(822,264),.034,1,-Math.PI/2);b.silk("GND_EXT",...at(822,282),.034,1,-Math.PI/2);
  b.silk("LVDS",...at(828,340),.034,1,-Math.PI/2);
  for(let i=0;i<20;i++)for(const [px,to] of [[440,462],[834,812]]){
    const y=343+i*18.7;b.trace([at(px,y),at(to,y+(i%2?6:-6))],.005);
    if(i%2)b.via(...at(to,y+6),.011);
  }

  // Underside: eight headstage sockets and the two power sections.
  const slots=[];
  for(let i=0;i<8;i++){
    const z=(i-3.5)*.225,x=-width/2+.11;
    b.soft("cream",x,.065,z,.17,.115,.185,-1,.01,.007);
    b.block("cream",x-.12,.02,z,.09,.03,.18,-1);
    for(let j=0;j<6;j++){
      const pz=z+(j-2.5)*.027;
      b.block("gold",x-.12,.041,pz,.09,.014,.015,-1);
      b.block("tin",x+.115,.011,pz,.07,.012,.011,-1);b.pad("tin",x+.13,-pz,.05,.018,-1);
      b.link([x+.15,-pz],[x+.42,-pz*.94],.005,-1);
    }
    b.silk(i<4?`RHD${4-i}`:`RHS${8-i}`,x+.235,-z,.045,-1,-Math.PI/2);
    slots.push([x-.15,b.level(.05,-1),z]);
  }
  const inductor=(x,z,s,text)=>{
    b.pad("tin",x,-z,s*1.25,s*.7,-1);b.soft("inductor",x,.05,z,s,.09,s,-1,.015,.01);
    b.silk(text,x,-z-s*.8,.036,-1);
  };
  b.leadless(-.02,-.42,.15,6,-1);b.chip(-.02,-.42,.15,.15,.04,null,{side:-1});
  b.leadless(.5,.36,.14,5,-1);b.chip(.5,.36,.14,.14,.04,null,{side:-1});
  inductor(-.3,-.52,.15,"L3");inductor(-.24,-.27,.13,"L1");inductor(.72,.5,.12,"L5");inductor(.5,.62,.12,"L6");inductor(.76,.22,.12,"L4");
  // Artwork below is mirrored front to back, so passives need matching positions.
  const under=(kind,x,z,axis,length)=>{
    const art=b.art["-1"].length;b.passive(kind,x,z,axis,length,-1);
    b.art["-1"].splice(art).forEach(paint=>b.draw(-1,(ctx,ink)=>{ctx.save();ctx.scale(1,-1);paint(ctx,ink);ctx.restore();}));
  };
  for(let i=0;i<4;i++){under("ceramic",-.46+i*.12,-.75,"z",.1);under("ceramic",-.02+(i-1.5)*.075,-.2,"z",.055);}
  for(let i=0;i<5;i++){under("ceramic",.3+i*.07,.12,"z",.055);under("resistor",.34+i*.07,-.02,"z",.05);under("resistor",.22,.22+i*.08,"x",.05);}
  b.silk("±7 V STIM SUPPLY",.3,.66,.05,-1);b.silk("3V3 / 1V8",.56,-.76,.05,-1);
  b.silk("STM32H747 NEURAL INTERFACE",-.12,-.62,.05,-1);
  const px=width/2-.05,pz=depth/2-.19;
  b.stand([[px,-pz],[px,pz],[-.5,-pz],[-.5,pz]]);
  b.finish(2048);
  return {slots,typeC,micro,chipParts,chip:[mx,b.level(.074,1),mz]};
}

export function makeBoard(group,name) {
  return name==="STM32H747"?controller(group,name):headstage(group,name);
}
