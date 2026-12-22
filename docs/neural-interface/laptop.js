import * as T from "./vendor/three.module.min.js";
import { softBox } from "./boards.js?v=26";

const WIDTH=2.6, DEPTH=1.8, BASE=.085, LID=1.72;
const FLOOR=.025; // height of the rubber feet

function texture(width,height,paint) {
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  paint(canvas.getContext("2d"),width,height);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

// An illustrative control panel: live traces, spikes, decoded velocity and settings.
function screenArt(ctx,w,h) {
  const font=(size,weight=500)=>{ctx.font=`${weight} ${size}px "Helvetica Neue",Arial,sans-serif`;};
  const panel=(x,y,pw,ph,color,r=12)=>{ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,pw,ph,r);ctx.fill();};
  const text=(value,x,y,size,color,weight)=>{font(size,weight);ctx.fillStyle=color;ctx.fillText(value,x,y);};
  let seed=7;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const wall=ctx.createLinearGradient(0,0,w,h);
  wall.addColorStop(0,"#9db8a2");wall.addColorStop(.55,"#557b69");wall.addColorStop(1,"#24443a");
  ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
  ctx.fillStyle="rgba(20,34,28,.55)";ctx.fillRect(0,0,w,40);
  text("Neural Interface",28,28,21,"#fff",700);
  ["File","View","Device","Help"].forEach((item,i)=>text(item,216+i*82,28,20,"#eef3ee"));
  panel(50,70,w-100,h-110,"#17211d",18);
  ["#ee6a5f","#f5bd4f","#61c454"].forEach((color,i)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(84+i*28,100,8.5,0,Math.PI*2);ctx.fill();});
  text("STM32H747  ·  USB connected",190,108,22,"#c9d6cd",600);
  const left=74,top=132,plotW=w-460;
  panel(left,top,plotW,430,"#0f1714");
  text("RHD2132 recording",left+20,top+34,20,"#8fc3a4",600);
  for(let row=0;row<9;row++){
    const y=top+72+row*41;
    ctx.strokeStyle=row%3===1?"#e0b071":"#7fc59b";ctx.lineWidth=2;ctx.beginPath();
    let spike=0;
    for(let x=0;x<plotW-40;x+=3){
      if(random()<.014)spike=5;
      const kick=[0,7,-6,-25,12,4][spike]||0;
      if(spike)spike--;
      const at=y+(random()-.5)*7+kick;
      x?ctx.lineTo(left+20+x,at):ctx.moveTo(left+20+x,at);
    }
    ctx.stroke();
  }
  const low=top+448,lowH=h-40-low-24;
  panel(left,low,plotW,lowH,"#0f1714");
  text("Decoded finger velocity",left+20,low+34,20,"#8fc3a4",600);
  for(const [color,shift] of [["#7fc59b",0],["#e0b071",1.9]]){
    ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();
    for(let x=0;x<plotW-40;x+=4){
      const at=low+lowH*.6+Math.sin(x*.016+shift)*lowH*.17+Math.sin(x*.041+shift*2)*lowH*.09;
      x?ctx.lineTo(left+20+x,at):ctx.moveTo(left+20+x,at);
    }
    ctx.stroke();
  }
  const side=left+plotW+20,sideW=w-74-side;
  panel(side,top,sideW,h-40-24-top,"#22302a");
  text("Control",side+22,top+38,23,"#eef3ee",700);
  ["Read signals","Predict movement","Closed loop","Stimulate"].forEach((name,i)=>{
    const y=top+88+i*56,on=i<2;
    text(name,side+22,y,20,"#c9d6cd");
    panel(side+sideW-74,y-21,50,27,on?"#5fa57b":"#55625b",14);
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(side+sideW-(on?38:60),y-7.5,10.5,0,Math.PI*2);ctx.fill();
  });
  text("Spike raster",side+22,top+328,20,"#8fc3a4",600);
  for(let row=0;row<14;row++)for(let i=0;i<20;i++){
    if(random()<.55)continue;
    ctx.fillStyle="#a9d6ba";ctx.fillRect(side+22+(i+random())*(sideW-50)/20,top+350+row*14,3,10);
  }
  panel(side+22,h-40-24-76,sideW-44,52,"#5fa57b");
  text("Open controls",side+sideW/2-66,h-40-24-43,21,"#fff",700);
}

const ROWS=[
  [["esc",1.5],..."F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12".split(" ").map(k=>[k,1]),["",1]],
  [..."` 1 2 3 4 5 6 7 8 9 0 - =".split(" ").map(k=>[k,1]),["delete",1.5]],
  [["tab",1.5],..."Q W E R T Y U I O P [ ] \\".split(" ").map(k=>[k,1])],
  [["caps lock",1.75],..."A S D F G H J K L ; '".split(" ").map(k=>[k,1]),["return",1.75]],
  [["shift",2.25],..."Z X C V B N M , . /".split(" ").map(k=>[k,1]),["shift",2.25]],
  [["fn",1],["control",1],["option",1],["command",1.25],["",5],["command",1.25],["option",1],["◀",1],["▲▼",1],["▶",1]],
];

// A laptop in the style of a MacBook, with its left-hand ports facing the board.
export function makeLaptop(group) {
  const metal=(color,roughness)=>new T.MeshStandardMaterial({color,roughness,metalness:.25});
  const matte=(color,roughness)=>new T.MeshStandardMaterial({color,roughness,metalness:0});
  const surfaces={ shell:metal(0xd3d7da,.42), trim:metal(0x9ea3a6,.38), pad:metal(0xc8ccd0,.5),
    black:matte(0x111315,.45), key:matte(0x1c1e21,.6), rubber:matte(0x2a2c2e,.9) };
  const add=(parent,geometry,surface,x,y,z)=>{
    const mesh=new T.Mesh(geometry,surface);
    mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  };
  const sheet=(parent,map,w,d,x,y,z,basic)=>{
    const surface=basic?new T.MeshBasicMaterial({map}):new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.8});
    const mesh=add(parent,new T.PlaneGeometry(w,d),surface,x,y,z);
    mesh.castShadow=false;
    return mesh;
  };
  const deck=FLOOR+BASE;
  add(group,softBox(WIDTH,BASE,DEPTH,.11,.014),surfaces.shell,0,FLOOR+BASE/2,0);
  for(const x of [-1,1])for(const z of [-1,1])
    add(group,new T.CylinderGeometry(.055,.055,FLOOR*1.6,20),surfaces.rubber,x*(WIDTH/2-.2),FLOOR*.8,z*(DEPTH/2-.18));

  // Keyboard: every key is a separate cap in a dark well.
  const unit=.142,gap=.016,wellW=14.5*unit+.03,wellD=6*unit+.02,wellZ=-.27;
  add(group,softBox(wellW,.008,wellD,.025,.002),surfaces.black,0,deck+.001,wellZ);
  const caps=[],marks=[];
  ROWS.forEach((row,r)=>{
    const total=row.reduce((sum,[,size])=>sum+size,0),scale=14.5/total;
    let cursor=-14.5*unit/2;
    for(const [name,size] of row){
      const w=size*scale*unit,x=cursor+w/2,z=wellZ+(r-2.5)*unit;
      caps.push([x,z,w-gap]);marks.push([name,x,z,w]);cursor+=w;
    }
  });
  const keys=new T.InstancedMesh(softBox(1,1,1,.09,.05),surfaces.key,caps.length);
  caps.forEach(([x,z,w],i)=>{
    const matrix=new T.Matrix4().makeScale(w,.022,unit-gap);
    matrix.setPosition(x,deck+.014,z);keys.setMatrixAt(i,matrix);
  });
  keys.receiveShadow=true;group.add(keys);
  sheet(group,texture(2048,Math.round(2048*wellD/wellW),(ctx,w)=>{
    const s=w/wellW;
    ctx.fillStyle="#e8ebe9";ctx.textAlign="center";ctx.textBaseline="middle";
    for(const [name,x,z] of marks){
      ctx.font=`500 ${(name.length>2?.027:.05)*s}px "Helvetica Neue",Arial,sans-serif`;
      ctx.fillText(name,(x+wellW/2)*s,(z-wellZ+wellD/2)*s);
    }
  }),wellW,wellD,0,deck+.0262,wellZ).rotation.x=-Math.PI/2;
  for(const side of [-1,1])sheet(group,texture(96,768,(ctx,w,h)=>{
    ctx.fillStyle="#4d5153";
    for(let y=8;y<h;y+=13)for(let x=8;x<w;x+=13){ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();}
  }),.105,.84,side*(wellW/2+.12),deck+.0012,wellZ).rotation.x=-Math.PI/2;
  add(group,softBox(1.02,.006,.62,.035,.002),surfaces.trim,0,deck-.0012,.54);
  add(group,softBox(1.006,.006,.606,.032,.002),surfaces.pad,0,deck+.0002,.54);
  add(group,softBox(.36,.012,.03,.012,.003),surfaces.trim,0,deck-.004,DEPTH/2-.012);

  // Left side: charging port, two USB-C ports and audio. Right side: USB-C and HDMI.
  const portY=FLOOR+BASE*.5;
  const slot=(side,z,width,height)=>{
    const hole=add(group,softBox(width,.012,height,height*.45,.002),surfaces.black,side*(WIDTH/2-.001),portY,z);
    // Turn the flat slot to face sideways, with its long edge along the case.
    hole.rotation.order="YXZ";hole.rotation.set(Math.PI/2,Math.PI/2,0);
    hole.castShadow=false;
  };
  const usb=[-.47,-.2];
  slot(-1,-.72,.15,.03);usb.forEach(z=>slot(-1,z,.105,.034));slot(-1,.02,.036,.034);
  slot(1,-.47,.105,.034);slot(1,-.22,.16,.04);

  // The lid is its own group, hinged at the back edge.
  const lid=new T.Group();
  lid.position.set(0,deck+.012,-DEPTH/2+.045);lid.rotation.x=-.30;group.add(lid);
  const hinge=add(group,new T.CylinderGeometry(.032,.032,WIDTH-.5,20),surfaces.black,0,deck+.002,-DEPTH/2+.045);
  hinge.rotation.z=Math.PI/2;
  const upright=(w,h,d,r,bevel)=>{const g=softBox(w,d,h,r,bevel);g.rotateX(Math.PI/2);return g;};
  add(lid,upright(WIDTH,LID,.045,.11,.012),surfaces.shell,0,LID/2,-.006);
  add(lid,upright(WIDTH-.035,LID-.035,.006,.095,.002),surfaces.black,0,LID/2,.0185);
  const viewW=WIDTH-.12,viewH=LID-.17;
  sheet(lid,texture(1536,Math.round(1536*viewH/viewW),screenArt),viewW,viewH,0,LID/2+.022,.0225,true);
  add(lid,upright(.27,.052,.004,.014,.001),surfaces.black,0,LID/2+.022+viewH/2-.024,.0235);
  const lens=add(lid,new T.CircleGeometry(.009,20),matte(0x33405a,.2),0,LID/2+.022+viewH/2-.024,.0262);
  lens.castShadow=false;
  return {usb:usb.map(z=>[-WIDTH/2,portY,z])};
}
