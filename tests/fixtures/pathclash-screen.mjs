// Independent PathClash bitmap: positions follow the site's 616-unit board
// (26 margin, 52 tile, 12 lane). seat 0 = violet, seat 1 = cyan. 3x3 AA.
export function pathClashFixture({scale=1.1,rotated=false,pawns=[{x:4,y:8},{x:4,y:0}],walls=[],turn=0,dots=[],left,ring=true,preview=null,cards=true,x=40,y=30}={}){
 const colors=[[139,92,246],[34,211,238]],remaining=left??[0,1].map(t=>10-walls.filter(w=>w.seat===t).length);
 const width=Math.ceil((616+380)*scale+x*2),height=Math.ceil(616*scale+y*2),data=new Uint8ClampedArray(width*height*4),shapes=[];
 const rect=(a,b,w,h,c,o=1)=>shapes.push({box:[a,b,a+w,b+h],hit:()=>true,c,o}),disk=(cx,cy,r,c,o=1,inner=0)=>shapes.push({box:[cx-r,cy-r,cx+r,cy+r],hit:(px,py)=>{const d=Math.hypot(px-cx,py-cy);return d<=r&&d>=inner;},c,o});
 const wall=(w,fill,stroke,sw,o=1)=>{const h=w.o==='h',a=26+w.x*64+(h?0:53),b=26+w.y*64+(h?53:0),ww=h?116:10,hh=h?10:116;rect(a-sw/2,b-sw/2,ww+sw,hh+sw,stroke,o);rect(a+sw/2,b+sw/2,ww-sw,hh-sw,fill,o);};
 rect(0,0,616,616,[11,18,32]);rect(26,20,564,3,colors[rotated?1:0],.82);rect(26,593,564,3,colors[rotated?0:1],.82);
 // The site keeps tile tints in place even when it rotates the board.
 for(let r=0;r<9;r++)for(let c=0;c<9;c++){rect(26+c*64,26+r*64,52,52,r===0?[39,35,75]:r===8?[14,54,69]:[20,30,50]);if(dots.some(d=>d.x===c&&d.y===r))disk(52+c*64,52+r*64,6.5,colors[0],.78);}
 walls.forEach((w,i)=>wall(w,[226,232,240],w.latest?colors[w.seat]:[148,163,184],w.latest?2:1));
 if(preview)preview.invalid?wall(preview,[159,53,59],[252,165,165],1,.6):wall(preview,colors[turn],[248,250,252],1,.88);
 pawns.forEach((p,t)=>{const cx=52+p.x*64,cy=52+p.y*64;if(ring&&t===turn)disk(cx,cy,22.25,colors[t],.65,19.75);disk(cx,cy,17.75,[248,250,252]);disk(cx,cy,15.25,colors[t]);disk(cx-4.5,cy-4.5,4,[255,255,255],.35);});
 // Avatar disc with a white glyph that leaves three equal coloured pieces.
 if(cards)for(const [t,top]of [[1,95],[0,345]]){disk(730,top,9.5,colors[t]);for(const gx of [725.5,731.5])rect(gx,top-3,1.6,7,[255,255,255]);}
 if(cards)for(const [t,top]of [[1,120],[0,370]])for(let i=0;i<remaining[t];i++)rect(720+i*21,top,19,7,colors[t],.9);
 for(let i=0;i<data.length;i+=4)data.set([246,248,252,255],i);
 for(const {box,hit,c,o}of shapes)for(let py=Math.floor(box[1]*scale+y);py<=Math.ceil(box[3]*scale+y);py++)for(let px=Math.floor(box[0]*scale+x);px<=Math.ceil(box[2]*scale+x);px++){
  if(px<0||py<0||px>=width||py>=height)continue;let n=0;for(const dy of [1/6,.5,5/6])for(const dx of [1/6,.5,5/6]){const ux=(px+dx-x)/scale,uy=(py+dy-y)/scale;if(ux>=box[0]&&ux<box[2]&&uy>=box[1]&&uy<box[3]&&hit(ux,uy))n++;}
  if(!n)continue;const i=(py*width+px)*4,a=o*n/9;for(let k=0;k<3;k++)data[i+k]=data[i+k]*(1-a)+c[k]*a;
 }
 return {width,height,data};
}
