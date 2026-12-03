// 별과 은하수만 담은 투명한 띠. 가로가 한 바퀴로 이어져(이음매 없음) 옆으로 흘려 보낼 수 있다
// 그림 화면과 사공의 눈이 같은 방식을 쓴다. 조금씩 나눠 만들 수 있게 generator로, 결과는 out.c
function* starStrip(w,h,out){
  const c=canvas(w,h), g=c.getContext('2d');
  const ang=x=>x/w*TAU, cs=(x,R,o=0)=>[Math.cos(ang(x))*R+o,Math.sin(ang(x))*R+o*0.37];
  const yb=x=>h*(0.42-0.3*Math.sin(ang(x)+0.9)), bw=h*0.12;
  const k=4, mw=Math.ceil(w/k), mh=Math.ceil(h/k), mc=canvas(mw,mh), mx=mc.getContext('2d'), img=mx.createImageData(mw,mh), d=img.data;
  for (let i=0;i<mw;i++){
    if (i%96===95) yield;
    const X=i*k, [a,b]=cs(X,2.2), [a2,b2]=cs(X,6), [a3,b3]=cs(X,10), yc=yb(X);
    for (let j=0;j<mh;j++){
      const Y=j*k, v=Y/h; let dd=(Y-yc)/bw;
      if (Math.abs(dd)>2.8) continue;
      dd+=fbm(a+3,b+v*2,3)*0.7;
      const core=Math.exp(-dd*dd*1.5); if (core<0.01) continue;
      const cloud=clamp(0.55+0.8*fbm(a2+v*4,b2-v*3,5),0,1.25);
      const lane=Math.pow(1-Math.abs(n2(a3+50+v*6,b3+v*4)),6)*Math.exp(-dd*dd*5);
      const I=clamp(core*cloud*(1-0.85*lane)*(1-0.4*v),0,1), warm=Math.exp(-dd*dd*5), p=(j*mw+i)*4;
      d[p]=lerp(115,255,warm); d[p+1]=lerp(130,226,warm); d[p+2]=lerp(215,200,warm); d[p+3]=I*255;
    }
  }
  mx.putImageData(img,0,0);
  g.save(); g.globalCompositeOperation='lighter'; g.globalAlpha=0.42; g.imageSmoothingQuality='high';
  g.drawImage(mc,0,0,mw*k,mh*k);
  g.drawImage(mc,0,0,1,mh,mw*k-k,0,k,mh*k);   // 오른쪽 끝 한 칸을 첫 열로 채워 이음매 방지
  g.restore();
  yield;
  for (let i=0, n=Math.round(w*h/(S*S)/260); i<n; i++){
    const x=rnd()*w, off=gauss()*bw*0.5, y=yb(x)+off; if (y>h||y<0) continue;
    const r=R(0.3,1)*S;
    g.fillStyle=`rgba(${rnd()<0.3?'255,236,210':'225,232,255'},${R(0.1,0.65)*Math.exp(-Math.abs(off)/bw)})`; g.fillRect(x,y,r,r);
  }
  const cols=['255,255,255','200,215,255','255,232,205'];
  for (let i=0, n=Math.round(w*h/(S*S)/420); i<n; i++){
    const x=rnd()*w, u=Math.pow(rnd(),1.3), y=u*h, q=Math.pow(rnd(),3);
    g.fillStyle=`rgba(${cols[rnd()*3|0]},${(0.22+q*0.65)*(1-0.55*u)})`; g.beginPath(); g.arc(x,y,(0.35+q*1.1)*S,0,7); g.fill();
  }
  out.c=c;
}

