// ---------- 사공의 눈: 배를 저어 다니는 360도 호수 ----------
// 하늘·달·먼 산은 아주 먼 원통 파노라마로, 섬·유등·물결은 호수 위 실제 위치(미터)에 두고 원근으로 그린다
const TAU=Math.PI*2, enterC={x:0,y:0}, CAM_H=1.5, LAKE_R=230, DREF=60, RT=120;
let panoReady=false, panoJob=null, prewarm=false, PW=1, PH=1, HY=1, FP=1, landTop=0;
let pSky=null, pStars=null, pMoon=null, pLand=null, glowSpr=null;
let panoMists=[], islands=[], lanterns=[], ripples=[];
let heading=0, hv=0, pitchP=0, pz=1, view=0, vt=0, ez=0, twistAcc=0, gA=0;
const boat={x:0,z:0,v:0}, drive={t:0,u:0}, keys=new Set();
const wrapA=a=>a-TAU*Math.floor((a+Math.PI)/TAU);

// 섬 그림 (기준거리 DREF에서 보이는 크기, 물가 기준선 bY 아래로는 물그림자)
function islandSprite(hw,hTop,withPine){
  const left=hw, right=hw*0.7, padX=withPine?H*0.3:hw*0.15, up=Math.ceil(withPine?hTop+H*0.42:hTop*1.5+16*S);
  const cw=Math.ceil(left+right+padX*2), chH=up*2, bX=Math.ceil(padX+left), bY=up;
  const c=canvas(cw,chH), g=c.getContext('2d'), pts=[];
  for (let x=-left; x<=right; x+=2*S){
    const u=clamp(x/(x<0?left:right),-1,1);
    pts.push([bX+x, bY-hTop*Math.pow(Math.cos(u*Math.PI/2),1.4)*(0.85+0.15*fbm(x*3/W+hw,7,5))-fbm(x*14/W,3+hw,4)*hTop*0.05]);
  }
  g.beginPath(); g.moveTo(bX-left,bY); for (const p of pts) g.lineTo(p[0],p[1]); g.quadraticCurveTo(bX,bY+hTop*0.06,bX-left,bY); g.closePath();
  g.fillStyle='#070a12'; g.fill();
  g.lineWidth=Math.max(1,1.3*S);
  for (let i=1;i<pts.length;i++){
    const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
    if (y1>y0){ g.strokeStyle=`rgba(175,195,230,${clamp((y1-y0)/S*0.25,0.05,0.35)})`; g.beginPath(); g.moveTo(x0,y0); g.lineTo(x1,y1); g.stroke(); }
  }
  let pk=pts[0]; for (const p of pts) if (p[1]<pk[1]) pk=p;
  if (withPine) drawPine(g,pk[0],pk[1]);
  else {
    g.fillStyle='#070a12'; g.strokeStyle='#070a12';
    for (const [x,y] of pts){
      if (rnd()>0.07 || y>bY-hTop*0.35) continue;
      const hh=R(5,12)*S; g.lineWidth=Math.max(1,0.7*S); g.beginPath(); g.moveTo(x,y+1); g.lineTo(x,y-hh); g.stroke();
      for (let s=0;s<3;s++){ g.beginPath(); g.ellipse(x,y-hh*(0.45+s*0.22),hh*(0.38-s*0.09),hh*0.13,0,0,7); g.fill(); }
    }
  }
  const tmp=canvas(cw,bY); tmp.getContext('2d').drawImage(c,0,0);
  const step=Math.max(1,Math.round(1.5*S));
  for (let y=bY; y<chH; y+=step){
    const src=2*bY-y-step; if (src<0) break;
    g.drawImage(tmp,0,src,cw,step,n2(y*0.06/S,9.1)*(1+(y-bY)/bY*6)*S,y,cw,step);
  }
  g.save(); g.globalCompositeOperation='source-atop';
  const gr=g.createLinearGradient(0,bY,0,chH); gr.addColorStop(0,'rgba(10,16,30,.5)'); gr.addColorStop(1,'rgba(3,5,10,.95)');
  g.fillStyle=gr; g.fillRect(0,bY,cw,chH-bY); g.restore();
  return {c,bX,bY,r:(left+right)/2/FP*DREF*0.9};
}

// 파노라마를 여러 조각으로 나눠 만든다: 한 번에 다 만들면 화면이 멈추므로 프레임 사이사이에 조금씩
function* panoSteps(){
  PW=Math.round(W*3.2); PH=Math.round(H*1.4); HY=Math.round(PH*0.54); FP=PW/TAU;
  const ang=x=>x/PW*TAU, cs=(x,R,o=0)=>[Math.cos(ang(x))*R+o,Math.sin(ang(x))*R+o*0.37];

  pSky=canvas(1,HY);
  { const g=pSky.getContext('2d'), gr=g.createLinearGradient(0,0,0,HY);
    gr.addColorStop(0,'#02040a'); gr.addColorStop(0.55,'#0b152b'); gr.addColorStop(0.9,'#1a2b47'); gr.addColorStop(1,'#2a3c5e');
    g.fillStyle=gr; g.fillRect(0,0,1,HY); }

  // 별과 은하수 (투명 띠, 그릴 때 천천히 흐르게 한다)
  pStars=canvas(PW,HY); const sg=pStars.getContext('2d');
  const yb=x=>HY*(0.42-0.3*Math.sin(ang(x)+0.9)), bw=HY*0.12;
  {
    const k=4, w=Math.ceil(PW/k), h=Math.ceil(HY/k), mc=canvas(w,h), mx=mc.getContext('2d'), img=mx.createImageData(w,h), d=img.data;
    for (let i=0;i<w;i++){
      if (i%96===95) yield;
      const X=i*k, [a,b]=cs(X,2.2), [a2,b2]=cs(X,6), [a3,b3]=cs(X,10), yc=yb(X);
      for (let j=0;j<h;j++){
        const Y=j*k, v=Y/HY; let dd=(Y-yc)/bw;
        if (Math.abs(dd)>2.8) continue;
        dd+=fbm(a+3,b+v*2,3)*0.7;
        const core=Math.exp(-dd*dd*1.5); if (core<0.01) continue;
        const cloud=clamp(0.55+0.8*fbm(a2+v*4,b2-v*3,5),0,1.25);
        const lane=Math.pow(1-Math.abs(n2(a3+50+v*6,b3+v*4)),6)*Math.exp(-dd*dd*5);
        const I=clamp(core*cloud*(1-0.85*lane)*(1-0.4*v),0,1), warm=Math.exp(-dd*dd*5), p=(j*w+i)*4;
        d[p]=lerp(115,255,warm); d[p+1]=lerp(130,226,warm); d[p+2]=lerp(215,200,warm); d[p+3]=I*255;
      }
    }
    mx.putImageData(img,0,0);
    sg.save(); sg.globalCompositeOperation='lighter'; sg.globalAlpha=0.42; sg.imageSmoothingQuality='high'; sg.drawImage(mc,0,0,w*k,h*k); sg.restore();
    const n=Math.round(PW*HY/(S*S)/260);
    for (let i=0;i<n;i++){
      const x=rnd()*PW, off=gauss()*bw*0.5, y=yb(x)+off; if (y>HY||y<0) continue;
      const r=R(0.3,1)*S;
      sg.fillStyle=`rgba(${rnd()<0.3?'255,236,210':'225,232,255'},${R(0.1,0.65)*Math.exp(-Math.abs(off)/bw)})`; sg.fillRect(x,y,r,r);
    }
    const cols=['255,255,255','200,215,255','255,232,205'];
    for (let i=0, m=Math.round(PW*HY/(S*S)/420); i<m; i++){
      const x=rnd()*PW, u=Math.pow(rnd(),1.3), y=u*HY, q=Math.pow(rnd(),3);
      sg.fillStyle=`rgba(${cols[rnd()*3|0]},${(0.22+q*0.65)*(1-0.55*u)})`; sg.beginPath(); sg.arc(x,y,(0.35+q*1.1)*S,0,7); sg.fill();
    }
  }
  yield;
  { const r=moon.r*1.1, mr=Math.ceil(r*10); pMoon=canvas(mr*2,mr*2); drawMoon(pMoon.getContext('2d'),{x:mr,y:mr,r},[0,0,mr*2,mr*2]); }
  yield;

  // 호수를 둘러싼 먼 산 다섯 겹
  const far=[66,86,124], near=[9,13,23], haze=[96,116,152], L=[];
  let topAll=HY;
  for (let i=0;i<5;i++){
    const t=i/4, A=H*(0.2-t*0.12), off=i*37.7+200, Rb=1.1+t*1.3, ys=new Float32Array(PW+1); let top=HY;
    for (let x=0;x<=PW;x++){
      const [a,b]=cs(x,Rb,off), [a2,b2]=cs(x,Rb*7,off*3);
      const h=Math.pow(clamp((0.5+0.5*fbm(a,b,3))*1.5-0.22,0,1.3),2.1)+fbm(a2,b2+5,5)*0.06;
      ys[x]=Math.min(HY,HY-A*1.7*h-H*0.004*(1-t)); if (ys[x]<top) top=ys[x];
    }
    L.push({ys,top,t}); topAll=Math.min(topAll,top);
    yield;
  }
  landTop=Math.max(0,Math.floor(topAll-6*S));
  pLand=canvas(PW,PH-landTop); const g=pLand.getContext('2d'); g.translate(0,-landTop);
  let gr=g.createLinearGradient(0,HY,0,PH); gr.addColorStop(0,'#111b33'); gr.addColorStop(1,'#03050a');
  g.fillStyle=gr; g.fillRect(0,HY,PW,PH-HY);
  const rim=g.createLinearGradient(0,0,PW,0);
  rim.addColorStop(0,'rgba(190,205,240,.04)'); rim.addColorStop(0.5,'rgba(225,230,250,.6)'); rim.addColorStop(1,'rgba(190,205,240,.04)');
  for (const [i,{ys,top,t}] of L.entries()){
    const col=mix(far,near,Math.pow(t,0.8)), ridge=()=>{ g.beginPath(); g.moveTo(0,ys[0]); for (let x=1;x<=PW;x++) g.lineTo(x,ys[x]); };
    const g2=g.createLinearGradient(0,top,0,HY);
    g2.addColorStop(0,rgba(col,1)); g2.addColorStop(0.55,rgba(col,1)); g2.addColorStop(1,rgba(mix(col,haze,0.75-t*0.3),1));
    ridge(); g.lineTo(PW,HY+1); g.lineTo(0,HY+1); g.closePath(); g.fillStyle=g2; g.fill();
    ridge(); g.lineWidth=Math.max(1,1.1*S); g.strokeStyle=rim; g.globalAlpha=0.55*(1-t)+0.12; g.stroke(); g.globalAlpha=1;
    if (i>=1 && i<=3){
      g.fillStyle=rgba(col,1); g.strokeStyle=rgba(col,1);
      for (let x=R(0,20)*S; x<PW; x+=R(4,26)*S){
        const [a,b]=cs(x,40,i*9.7); if (n2(a,b)<0.1) continue;
        const y=ys[x|0]+1, hh=R(4,10)*S*(0.6+t);
        g.lineWidth=Math.max(1,0.6*S); g.beginPath(); g.moveTo(x,y); g.lineTo(x,y-hh); g.stroke();
        for (let s=0;s<3;s++){ g.beginPath(); g.ellipse(x,y-hh*(0.45+s*0.22),hh*(0.38-s*0.09),hh*0.13,0,0,7); g.fill(); }
      }
    }
    yield;
  }
  // 먼 산의 물그림자 (가장자리는 반대편으로 이어 붙여 이음매 없이)
  { const tmp=canvas(PW,HY-landTop); tmp.getContext('2d').drawImage(pLand,0,0);
    const step=Math.max(1,Math.round(1.5*S));
    for (let y=HY; y<PH; y+=step){
      const src=2*HY-y-step-landTop; if (src<0) break;
      const kk=(y-HY)/(PH-HY), ox=n2(y*0.06/S,4.2)*(1+kk*8)*S;
      g.drawImage(tmp,0,src,PW,step,ox,y,PW,step); g.drawImage(tmp,0,src,PW,step,ox+(ox>0?-PW:PW),y,PW,step);
    } }
  yield;
  gr=g.createLinearGradient(0,HY,0,PH); gr.addColorStop(0,'rgba(14,22,40,.42)'); gr.addColorStop(1,'rgba(3,5,10,.93)');
  g.fillStyle=gr; g.fillRect(0,HY,PW,PH-HY);
  for (let i=0, n=Math.round((PH-HY)/S*4); i<n; i++){
    const k=Math.pow(rnd(),1.6);
    g.fillStyle=`rgba(170,190,225,${R(0.015,0.05)})`; g.fillRect(rnd()*PW,HY+k*(PH-HY),R(20,160)*S*(0.4+k),Math.max(1,S*0.6));
  }
  gr=g.createLinearGradient(0,HY-H*0.05,0,HY+H*0.03);
  gr.addColorStop(0,'rgba(125,145,180,0)'); gr.addColorStop(0.62,'rgba(125,145,180,.24)'); gr.addColorStop(1,'rgba(125,145,180,0)');
  g.fillStyle=gr; g.fillRect(0,HY-H*0.05,PW,H*0.08);
  // 먼 물가 마을의 불빛
  g.save(); g.globalCompositeOperation='lighter';
  for (let i=0;i<16;i++){
    const x=PW*0.78+gauss()*W*0.07, y=HY-R(1,7)*S, r=R(0.8,1.8)*S;
    const gl=g.createRadialGradient(x,y,0,x,y,r*6); gl.addColorStop(0,'rgba(255,190,110,.9)'); gl.addColorStop(1,'rgba(255,160,80,0)');
    g.fillStyle=gl; g.beginPath(); g.arc(x,y,r*6,0,7); g.fill();
    for (let k=0;k<6;k++){ g.fillStyle=`rgba(255,175,100,${0.25*(1-k/6)})`; g.fillRect(x-r*1.5+R(-1,1)*S,HY+(2+k*3)*S,r*3,Math.max(1,0.8*S)); }
  }
  g.restore();
  drawGrain({c:pLand,g});
  yield;

  // 호수 위의 것들: 소나무 섬(그림 속 그 섬), 작은 바위섬, 물 위 등불, 물결
  islands=[];
  { const a=-0.3*TAU; islands.push({x:DREF*Math.sin(a),z:DREF*Math.cos(a),spr:islandSprite(W*0.5,H*0.2,true)}); }
  yield;
  for (const [a,d] of [[0.75,115],[2.4,140],[-2.6,95],[1.6,175]]){
    islands.push({x:d*Math.sin(a),z:d*Math.cos(a),spr:islandSprite(W*R(0.07,0.13),H*R(0.025,0.05),false)});
  }
  for (const s of islands) s.r=s.spr.r;
  yield;
  glowSpr=canvas(64,64);
  { const x=glowSpr.getContext('2d'), gl=x.createRadialGradient(32,32,0,32,32,32);
    gl.addColorStop(0,'rgba(255,200,120,1)'); gl.addColorStop(0.2,'rgba(255,170,90,.55)'); gl.addColorStop(1,'rgba(255,150,70,0)');
    x.fillStyle=gl; x.fillRect(0,0,64,64); }
  lanterns=[];
  for (let k=0;k<200 && lanterns.length<30;k++){
    const a=rnd()*TAU, d=12+Math.pow(rnd(),0.8)*190, x=d*Math.sin(a), z=d*Math.cos(a);
    if (islands.some(s=>Math.hypot(x-s.x,z-s.z)<s.r+8)) continue;
    lanterns.push({x,z,ph:rnd()*TAU});
  }
  ripples=[];
  for (let k=0;k<260;k++) ripples.push({u:rnd()*RT,v:rnd()*RT,l:R(0.8,2.4),ph:rnd()*TAU});
  panoMists=[];
  for (let k=0;k<12;k++) panoMists.push({x:rnd()*PW,y:HY+R(-0.06,0.05)*H,w:W*R(0.4,0.9),h:H*R(0.03,0.07),v:W*R(0.004,0.012)*(rnd()<0.3?-1:1),a:R(0.05,0.12)});
  panoReady=true; prewarm=true;
}
function stepPano(){
  if (!panoJob) return;
  const t0=performance.now();
  while (performance.now()-t0<10){ if (panoJob.next().done){ panoJob=null; return; } }
  setTimeout(stepPano,0);
}
function finishPano(){ while (panoJob && !panoJob.next().done); panoJob=null; }

// 배 몰기: 노 젓기(앞뒤)와 키(좌우)
function sail(dt){
  boat.v+=(drive.t*6-boat.v)*(1-Math.exp(-dt*(drive.t?0.7:0.3)));
  heading+=drive.u*dt*(0.45+0.08*Math.abs(boat.v));
  boat.x+=Math.sin(heading)*boat.v*dt; boat.z+=Math.cos(heading)*boat.v*dt;
  for (const s of islands){
    const dx=boat.x-s.x, dz=boat.z-s.z, d=Math.hypot(dx,dz)||1;
    if (d<s.r){ boat.x=s.x+dx/d*s.r; boat.z=s.z+dz/d*s.r; boat.v*=0.4; }
  }
  const rr=Math.hypot(boat.x,boat.z);
  if (rr>LAKE_R){ boat.x*=LAKE_R/rr; boat.z*=LAKE_R/rr; boat.v*=0.5; }
}

// 파노라마 좌표(가로 0 = 보는 방향, 세로 HY = 수평선)에서 호수 위 물체 그리기
function drawLake(t,a,hw){
  ctx.fillStyle='rgb(175,195,230)';
  for (const r of ripples){
    const dx=((r.u-boat.x)%RT+RT)%RT-RT/2, dz=((r.v-boat.z)%RT+RT)%RT-RT/2, d=Math.hypot(dx,dz);
    if (d<2.2) continue;
    const an=wrapA(Math.atan2(dx,dz)-heading), x=an*FP; if (Math.abs(x)>hw) continue;
    const len=r.l*FP/d;
    ctx.globalAlpha=a*Math.min(0.16,2.4/d)*(0.6+0.4*Math.sin(t*1.3+r.ph));
    ctx.fillRect(x-len/2,HY+CAM_H*FP/d,len,Math.max(1,S*0.8));
  }
  const objs=[];
  for (const s of islands){
    const dx=s.x-boat.x, dz=s.z-boat.z, d=Math.max(1,Math.hypot(dx,dz)), x=wrapA(Math.atan2(dx,dz)-heading)*FP, k=DREF/d;
    if (Math.abs(x)-s.spr.c.width*k>hw) continue;
    objs.push({d,f:()=>{ ctx.globalAlpha=a; ctx.drawImage(s.spr.c,x-s.spr.bX*k,HY+CAM_H*FP/d-s.spr.bY*k,s.spr.c.width*k,s.spr.c.height*k); }});
  }
  for (const L of lanterns){
    const dx=L.x-boat.x, dz=L.z-boat.z, d=Math.hypot(dx,dz); if (d<1.5) continue;
    const x=wrapA(Math.atan2(dx,dz)-heading)*FP; if (Math.abs(x)>hw+40) continue;
    objs.push({d,f:()=>{
      const s=FP/d, y=HY+CAM_H*s+Math.sin(t*1.2+L.ph)*0.04*s, gr=Math.max(3,1.3*s);
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=a*(0.55+0.15*Math.sin(t*3+L.ph)); ctx.drawImage(glowSpr,x-gr,y-0.2*s-gr,gr*2,gr*2);
      ctx.globalAlpha=a*0.3; ctx.drawImage(glowSpr,x-gr*0.4,y,gr*0.8,gr*2.4);
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha=a; ctx.fillStyle='#ffd9a0';
      const bw=Math.max(1.2,0.22*s), bh=Math.max(1.6,0.28*s); ctx.fillRect(x-bw/2,y-bh,bw,bh);
    }});
  }
  objs.sort((p,q)=>q.d-p.d);
  for (const o of objs) o.f();
  ctx.globalAlpha=a;
}

function drawWake(t,a,bob,roll,sp){
  if (sp<0.03) return;
  const u=Math.min(W,H), dir=boat.v>0?1:-1;
  ctx.save(); ctx.translate(W/2,H+bob*1.5); ctx.rotate(roll*1.5);
  ctx.strokeStyle='rgb(200,215,240)'; ctx.lineWidth=Math.max(1,1.2*S);
  for (let i=0;i<16;i++){
    const k=((t*0.9*dir+i/16)%1+1)%1;
    for (const sg of [-1,1]){
      const x=sg*(u*0.04+k*u*0.62), y=-u*0.25+k*u*0.27;
      ctx.globalAlpha=a*sp*(1-k)*0.55; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+sg*u*0.05,y+u*0.008); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBow(t,e,bob,roll){
  const u=Math.min(W,H), lx=u*0.22, ly=-u*0.28, fl=0.85+0.15*Math.sin(t*9)*Math.sin(t*5.3);
  const hull=()=>{ ctx.beginPath(); ctx.moveTo(-u*0.6,0); ctx.quadraticCurveTo(-u*0.2,-u*0.12,0,-u*0.26); ctx.quadraticCurveTo(u*0.2,-u*0.12,u*0.6,0); };
  ctx.save(); ctx.translate(W/2,H+bob*1.5); ctx.rotate(roll*1.5); ctx.globalAlpha=e;
  hull(); ctx.lineTo(u*0.6,u*0.1); ctx.lineTo(-u*0.6,u*0.1); ctx.closePath(); ctx.fillStyle='#05070c'; ctx.fill();
  hull(); ctx.strokeStyle='rgba(170,190,230,.3)'; ctx.lineWidth=Math.max(1,1.4*S); ctx.stroke();
  ctx.strokeStyle='#05070c'; ctx.lineWidth=Math.max(2,3*S); ctx.beginPath(); ctx.moveTo(u*0.25,-u*0.09); ctx.lineTo(lx,ly); ctx.stroke();
  ctx.globalCompositeOperation='lighter';
  const gl=ctx.createRadialGradient(lx,ly+u*0.02,0,lx,ly+u*0.02,u*0.2);
  gl.addColorStop(0,`rgba(255,185,100,${0.5*fl})`); gl.addColorStop(1,'rgba(255,150,70,0)');
  ctx.fillStyle=gl; ctx.beginPath(); ctx.arc(lx,ly+u*0.02,u*0.2,0,7); ctx.fill();
  ctx.globalCompositeOperation='source-over';
  ctx.fillStyle='#ffd59a'; ctx.beginPath(); ctx.ellipse(lx,ly+u*0.02,u*0.012,u*0.017,0,0,7); ctx.fill();
  ctx.restore();
}

function drawPano(t,a,e){   // a: 불투명도, e: 전환 진행도
  const z=pz*(1.3-0.3*e), sp=Math.min(1,Math.abs(boat.v)/6);
  const roll=Math.sin(t*0.7)*0.01*(1+sp), bob=Math.sin(t*0.9)*H*0.006*(1+sp*1.5);
  heading=wrapA(heading);
  const hw=W/(2*z)*1.15, cy=H*0.56+pitchP+bob;          // hw: 화면 절반 폭(파노라마 픽셀), 기울기 여유 포함
  let x0=-(PW/2+heading/TAU*PW); x0=((x0%PW)+PW)%PW-PW;
  const vis=ox=>ox<hw && ox+PW>-hw;                     // 화면에 걸치는 조각만 그린다
  ctx.setTransform(1,0,0,1,0,0); ctx.translate(W/2,cy); ctx.rotate(roll); ctx.scale(z,z); ctx.translate(0,-HY);
  ctx.globalAlpha=a;
  const top=HY-cy/z*1.2;
  if (top<0){ ctx.fillStyle='#02040a'; ctx.fillRect(-hw,top,hw*2,-top+1); }
  ctx.drawImage(pSky,-hw,0,hw*2,HY);
  // 별과 은하수: 하늘이 도는 것처럼 아주 천천히 흐른다 (15분에 한 바퀴)
  let s0=x0+t*PW/900; s0=((s0%PW)+PW)%PW-PW;
  for (const ox of [s0,s0+PW]) if (vis(ox)) ctx.drawImage(pStars,ox,0);
  for (const ox of [x0,x0+PW]){ const mx=ox+PW/2; if (Math.abs(mx)<hw+pMoon.width/2) ctx.drawImage(pMoon,mx-pMoon.width/2,HY*0.42-pMoon.height/2); }
  for (const ox of [x0,x0+PW]) if (vis(ox)) ctx.drawImage(pLand,ox,landTop);
  for (const ox of [x0,x0+PW]){ const mx=ox+PW/2; if (Math.abs(mx)<hw+moon.r*5){ ctx.globalAlpha=a; shimmer(t,mx,HY,PH,moon.r*1.1,PH-HY); } }
  for (const m of panoMists) for (const ox of [x0,x0+PW]){
    const x=ox+m.x; if (x+m.w/2<-hw || x-m.w/2>hw) continue;
    ctx.globalAlpha=a*m.a*(0.8+0.2*Math.sin(t*0.2+m.y)); ctx.drawImage(mistSpr,x-m.w/2,m.y-m.h/2,m.w,m.h);
  }
  ctx.globalAlpha=a;
  drawLake(t,a,hw);
  ctx.setTransform(1,0,0,1,0,0);
  drawWake(t,a,bob,roll,sp);
  drawBow(t,a,bob,roll);
}

const eyeBtn=document.getElementById('eye'), stick=document.getElementById('stick'), knob=stick.querySelector('.knob');
let hintTimer=0, stickId=null;
function showHint(text){ hint.textContent=text; hint.classList.remove('off'); clearTimeout(hintTimer); hintTimer=setTimeout(()=>hint.classList.add('off'),5000); }
function enterPano(){
  if (view===1) return;
  finishPano();
  const T=xf(0.72); enterC.x=BOAT.x*T.sc+T.tx; enterC.y=BOAT.y*T.sc+T.ty;
  heading=0; hv=0; pitchP=0; pz=1; view=1; twistAcc=0;
  boat.x=boat.z=boat.v=0; drive.t=drive.u=0;
  bubble.classList.remove('show'); document.body.classList.add('pano');
  eyeBtn.textContent='↩ 그림으로'; eyeBtn.setAttribute('aria-pressed','true');
  showHint('왼쪽 아래 노(또는 방향키·WASD)로 배를 저어 보세요 · 끌어서 둘러보기 · Esc로 돌아가기');
}
function exitPano(){
  if (view===0) return;
  view=0; hv=0; drive.t=drive.u=0; boat.v=0; keys.clear();
  bubble.classList.remove('show'); document.body.classList.remove('pano');
  eyeBtn.textContent='⟳ 사공의 눈으로'; eyeBtn.setAttribute('aria-pressed','false');
}
eyeBtn.addEventListener('click',()=>{ if (!musicTouched && !musicOn) setMusic(true); view===1?exitPano():enterPano(); });

// 노 젓기 손잡이: 위로 밀면 앞으로, 아래로 당기면 뒤로, 좌우로 키를 꺾는다
function stickMove(e){
  const r=stick.getBoundingClientRect(), Rr=r.width/2;
  let dx=e.clientX-(r.left+Rr), dy=e.clientY-(r.top+Rr); const m=Math.hypot(dx,dy);
  if (m>Rr){ dx*=Rr/m; dy*=Rr/m; }
  knob.style.transform=`translate(${dx}px,${dy}px)`;
  drive.t=clamp(-dy/Rr,-0.5,1); drive.u=dx/Rr;
}
stick.addEventListener('pointerdown',e=>{
  e.stopPropagation(); stickId=e.pointerId; try{ stick.setPointerCapture(e.pointerId); }catch(_){}
  if (!musicTouched && !musicOn) setMusic(true);
  stickMove(e);
});
stick.addEventListener('pointermove',e=>{ if (e.pointerId===stickId) stickMove(e); });
const stickEnd=e=>{ if (e.pointerId!==stickId) return; stickId=null; knob.style.transform=''; drive.t=drive.u=0; };
stick.addEventListener('pointerup',stickEnd);
stick.addEventListener('pointercancel',stickEnd);
const DRIVE_KEYS=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d']);
document.addEventListener('keydown',e=>{
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  if (view===1 && DRIVE_KEYS.has(k)){ keys.add(k); e.preventDefault(); }
});
document.addEventListener('keyup',e=>{ keys.delete(e.key.length===1?e.key.toLowerCase():e.key); });
addEventListener('blur',()=>keys.clear());
function readKeys(){
  if (stickId!==null || view!==1) return;
  drive.t=(keys.has('ArrowUp')||keys.has('w')?1:0)-(keys.has('ArrowDown')||keys.has('s')?0.5:0);
  drive.u=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0);
}

