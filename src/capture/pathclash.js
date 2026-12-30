// Reader for the default PathClash board (dark navy tiles, violet/cyan sides).
// Geometry comes from the two thin goal lines; the SVG viewBox puts them 4.5
// units outside a 564-unit grid of 52-unit tiles and 12-unit lanes.
// Owners keep the app's slots: 0 = cyan (teal), 1 = violet (shown as pink).
import {gridGeometry} from './screen-recognition.js';
import {resolveObservedWalls} from './wall-observation.js';
import {snapshotFromDraft,checkedSnapshot} from './observed-state.js';
import {moves} from '../game/engine.js';
export const pathClashSource='pathclash';
const GRID=564,GAP=12/64,LINE=4.5;
// Antialiased, translucent strokes (goal lines, turn ring).
function strokeColor(r,g,b){
 if(g-r>=40&&b-r>=45&&b>=90&&Math.abs(b-g)<65)return 0;
 if(b-g>=38&&b-r>=22&&r-g>=8&&b>=90)return 1;
 return -1;
}
// A violet ring over the teal goal row loses its red excess, so only blue counts.
const ringColor=(r,g,b)=>strokeColor(r,g,b)===0?0:b>=105&&b-g>=35&&b-r>=22?1:-1;
// Opaque pawn fills; washed-out highlights and tinted tiles do not qualify.
function fillColor(r,g,b){
 if(g>=150&&b>=170&&g-r>=90)return 0;
 if(b>=170&&b-g>=90&&b-r>=50)return 1;
 return -1;
}
const wallPixel=(r,g,b)=>Math.min(r,g,b)>=185&&Math.max(r,g,b)-Math.min(r,g,b)<=45;
const at=(image,x,y,test)=>{const px=Math.floor(x),py=Math.floor(y);if(px<0||py<0||px>=image.width||py>=image.height)return -1;const i=(py*image.width+px)*4;return test(image.data[i],image.data[i+1],image.data[i+2]);};

export function detectPathClash(image){
 const {width:w,height:h,data}=image,lines=[];
 for(let y=0;y<h;y++){
  let owner=-1,start=0;
  for(let x=0;x<=w;x++){
   const i=(y*w+x)*4,now=x<w?strokeColor(data[i],data[i+1],data[i+2]):-1;
   if(now===owner)continue;
   if(owner>=0&&x-start>=180){
    const line=lines.find(l=>l.owner===owner&&y-l.bottom<=1&&Math.abs(l.x0-start)<=3&&Math.abs(l.x1-x)<=3);
    if(line){line.bottom=y;line.x0=Math.min(line.x0,start);line.x1=Math.max(line.x1,x);}else lines.push({owner,x0:start,x1:x,top:y,bottom:y});
   }
   owner=now;start=x;
  }
 }
 const results=[];
 for(const a of lines)for(const b of lines){
  if(a.owner===b.owner||a.top>=b.top||Math.abs(a.x0-b.x0)>3||Math.abs(a.x1-b.x1)>3)continue;
  const width=(a.x1-a.x0+b.x1-b.x0)/2,u=width/GRID,y0=(a.top+a.bottom+1)/2,y1=(b.top+b.bottom+1)/2;
  if(a.bottom-a.top>6*u+2||b.bottom-b.top>6*u+2||Math.abs(y1-y0-width-2*LINE*u)>Math.max(4,width*.015))continue;
  const rect={x:(a.x0+b.x0)/2,y:y0+LINE*u,width,height:y1-y0-2*LINE*u},gap={x:GAP,y:GAP};
  // Two lines alone are not a board: tiles must be dark, lanes darker.
  const grid=gridGeometry(rect,gap);let tiles=0;
  for(let y=1;y<8;y++)for(let x=0;x<9;x++){const c=grid.cell(x,y);if([[.15,.15],[.85,.15],[.15,.85],[.85,.85]].filter(([s,t])=>at(image,c.x+c.width*s,c.y+c.height*t,(r,g,b)=>Math.max(r,g,b)<95&&b-r>=10)===true).length>=3)tiles++;}
  if(tiles>=50)results.push({rect,gap,cells:tiles+18,score:tiles+18,source:pathClashSource});
 }
 return results;
}
function goalOwner(image,rect,top){
 const u=rect.width/GRID,y=top?rect.y-LINE*u:rect.y+rect.height+LINE*u,votes=[0,0];
 for(let n=0;n<60;n++)for(const d of [0,-1,1]){const o=at(image,rect.x+(n+.5)*rect.width/60,y+d*u,strokeColor);if(o>=0){votes[o]++;break;}}
 const t=votes[0]>votes[1]?0:1;return votes[t]>=30&&votes[1-t]<=6?t:null;
}
function ringOwner(image,c,u){
 const votes=[0,0];
 for(let i=0;i<32;i++){const a=i*Math.PI/16;for(let r=20;r<=22;r+=.5){const o=at(image,c.x+Math.cos(a)*r*u,c.y+Math.sin(a)*r*u,ringColor);if(o>=0){votes[o]++;break;}}}
 return votes[0]>=24?0:votes[1]>=24?1:-1;
}
function pawnOwner(image,c,u){
 const votes=[0,0];
 for(const r of [9.5,11.5])for(let i=0;i<16;i++){const a=i*Math.PI/8,o=at(image,c.x+Math.cos(a)*r*u,c.y+Math.sin(a)*r*u,fillColor);if(o>=0)votes[o]++;}
 return votes[0]>=22?0:votes[1]>=22?1:-1;
}
// Remaining walls: the longest regular row of equally wide solid segments in
// each side's colour, outside the board. Spent segments are nearly invisible.
// Real segments are 18+ board units wide. Avatar icons split their disc into
// narrower equal pieces (under 10), which once read as three remaining walls.
export function readWallStocks(image,rect){
 const {width:w,height:h,data}=image,u=rect.width/GRID,pad=30*u,narrow=Math.max(6,11*u),best=[0,0],previous=[[],[]];
 const color=(r,g,b)=>b>=150&&g-r>=120&&g>=120?0:b>=150&&b-g>=80&&b-r>=40&&g<=150?1:-1;
 for(let y=0;y<h;y++){
  const runs=[[],[]],inside=y>rect.y-pad&&y<rect.y+rect.height+pad;let owner=-1,start=0;
  for(let x=0;x<=w;x++){
   if(inside&&x>=rect.x-pad&&x<rect.x+rect.width+pad){if(owner>=0&&x-start>=narrow)runs[owner].push([start,x]);owner=-1;x=Math.max(x,Math.floor(rect.x+rect.width+pad));start=x+1;continue;}
   const i=(y*w+x)*4,now=x<w?color(data[i],data[i+1],data[i+2]):-1;if(now===owner)continue;
   if(owner>=0&&x-start>=narrow)runs[owner].push([start,x]);owner=now;start=x;
  }
  for(const t of [0,1]){
   const groups=[];
   for(const run of runs[t]){const last=groups.at(-1),end=last?.at(-1),size=run[1]-run[0];if(end&&Math.abs(size-(last[0][1]-last[0][0]))<=2&&run[0]-end[1]<=Math.max(5,size*.3))last.push(run);else groups.push([run]);}
   // Confirm the same segments on three consecutive rows: text never repeats.
   const now=groups.filter(g=>g.length>=2).map(g=>{const p=previous[t].find(p=>p.n===g.length&&Math.abs(p.x-g[0][0])<=1);return {n:g.length,x:g[0][0],rows:(p?.rows??0)+1};});
   for(const g of now)if(g.rows>=3)best[t]=Math.max(best[t],g.n);
   previous[t]=now;
  }
 }
 return best.map(n=>n>=2&&n<=10?n:null);
}
const wallKey=w=>`${w.o}:${w.x}:${w.y}`;
// All walls share one colour. Keep known owners, then use the latest wall's
// outline and the stock counters. Without history only the totals are knowable.
export function assignWallOwners(walls,{known=[],stocks=[null,null],latest=null,turn=null}={}){
 const locked=new Map(known.map(w=>[wallKey(w),w.owner])),total=walls.length,left=total===20?[0,0]:[...stocks];
 for(const t of [0,1])if(left[t]===null&&left[1-t]!==null){const n=10-(total-(10-left[1-t]));if(n>=0&&n<=10)left[t]=n;}
 const out=walls.map(w=>({type:'wall',x:w.x,y:w.y,o:w.o,owner:locked.get(wallKey(w))??(latest&&wallKey(latest)===wallKey(w)?latest.owner:null)}));
 const open=out.filter(w=>w.owner===null),fail=issue=>({walls:out.map(w=>({...w,owner:w.owner??0})),issue,estimated:false});
 if(left.every(n=>n!==null)){
  if(20-left[0]-left[1]!==total)return fail('설치된 벽과 남은 벽 수가 아직 맞지 않습니다. 벽 미리보기나 가림을 확인하세요.');
  const need=[0,1].map(t=>10-left[t]-out.filter(w=>w.owner===t).length);
  if(need.some(n=>n<0))return fail('벽 주인과 남은 벽 수가 맞지 않습니다. 현재 화면을 재동기화하세요.');
  const estimated=need[0]>0&&need[1]>0;for(const w of open)w.owner=need[0]-->0?0:1;
  return {walls:out,issue:null,estimated};
 }
 if(!open.length)return {walls:out,issue:null,estimated:false};
 const fresh=latest&&!locked.has(wallKey(latest));
 if(open.length===1&&(fresh||turn!==null)){open[0].owner=fresh?1-latest.owner:turn;return {walls:out,issue:null,estimated:false};}
 return fail('남은 벽 수를 읽지 못했습니다. 오른쪽 플레이어 카드까지 보이게 하세요.');
}
function readWalls(image,grid,u){
 const raw=[];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)for(const o of ['h','v']){
  const c=grid.joint(x,y),a=grid.center(x,y),b=grid.center(x+1,y+1),horizontal=o==='h';
  const solid=(px,py,span)=>{let hits=0;for(let i=-4;i<=4;i++)if(at(image,px+(horizontal?i*span*u/4:0),py+(horizontal?0:i*span*u/4),wallPixel)===true)hits++;return hits>=8;};
  for(const d of [0,-1.5,1.5]){const s=d*u;if(horizontal?solid(a.x,c.y+s,20)&&solid(c.x,c.y+s,8)&&solid(b.x,c.y+s,20):solid(c.x+s,a.y,20)&&solid(c.x+s,c.y,8)&&solid(c.x+s,b.y,20)){raw.push({type:'wall',x,y,o,owner:0});break;}}
 }
 return raw;
}
// An invalid hover preview is a red bar that can cover installed walls. Nothing
// else on the board is red, so such a frame says nothing about missing walls.
function invalidPreview(image,grid){
 const red=(px,py)=>at(image,px,py,(r,g,b)=>r-g>=45&&r-b>=35&&r>=90)===true;
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const c=grid.joint(x,y),a=grid.center(x,y),b=grid.center(x+1,y+1);
  if(red(c.x,c.y)&&(red(a.x,c.y)&&red(b.x,c.y)||red(c.x,a.y)&&red(c.x,b.y)))return true;
 }
 return false;
}
// The most recent wall has a 2-unit outline in its owner's colour.
function outlineOwner(image,grid,u,w){
 const c=grid.joint(w.x,w.y),votes=[0,0],h=w.o==='h';
 for(const side of [-1,1])for(let i=-13;i<=13;i++){const along=i*4*u;for(let d=4;d<=6.5;d+=.5){const o=at(image,c.x+(h?along:side*d*u),c.y+(h?side*d*u:along),strokeColor);if(o>=0){votes[o]++;break;}}}
 return votes[0]>=38&&votes[1]<=8?0:votes[1]>=38&&votes[0]<=8?1:-1;
}
export function recognizePathClash(image,rect,{gap=GAP,knownWalls=[],turn=null}={}){
 const grid=gridGeometry(rect,gap),u=rect.width/GRID,candidates=[[],[]],rings=[],dots=[],notes=[];
 const topOwner=goalOwner(image,rect,true),bottomOwner=goalOwner(image,rect,false),bottom=topOwner!==null&&bottomOwner===1-topOwner?topOwner:null;
 for(let y=0;y<9;y++)for(let x=0;x<9;x++){
  const c=grid.center(x,y),owner=pawnOwner(image,c,u);
  if(owner>=0){candidates[owner].push({x,y});if(ringOwner(image,c,u)===owner)rings.push(owner);continue;}
  let inner=0,outer=0;for(let i=0;i<12;i++){const a=i*Math.PI/6;if(at(image,c.x+Math.cos(a)*3.5*u,c.y+Math.sin(a)*3.5*u,strokeColor)===1)inner++;if(at(image,c.x+Math.cos(a)*11*u,c.y+Math.sin(a)*11*u,strokeColor)===1)outer++;}
  if(inner>=10&&outer<=2)dots.push({x,y});
 }
 const p=candidates.map(list=>list.length===1?list[0]:null);
 candidates.forEach((list,t)=>{if(list.length!==1)notes.push(`${t===0?'청록':'보라'} 말 후보 ${list.length}개: 검토 보드에서 위치를 지정하세요.`);});
 const raw=readWalls(image,grid,u),resolved=resolveObservedWalls(raw,knownWalls.map(w=>({...w,owner:0})));
 const outlined=resolved.walls.map(w=>({...w,owner:outlineOwner(image,grid,u,w)})).filter(w=>w.owner>=0);
 const stocks=readWallStocks(image,rect),evidence={stocks,latest:outlined.length===1?outlined[0]:null,turn};
 let owned=assignWallOwners(resolved.walls,{known:knownWalls,...evidence});
 // After an undo or new game, remembered owners may no longer fit the counters.
 if(owned.issue&&knownWalls.length){const fresh=assignWallOwners(resolved.walls,evidence);if(!fresh.issue&&stocks.some(n=>n!==null))owned=fresh;}
 const covered=invalidPreview(image,grid);
 if(covered)notes.push('벽 미리보기가 보드를 가리고 있습니다. 마우스를 옮기면 이어서 읽습니다.');
 else if(owned.issue)notes.push(owned.issue);
 const draft={source:pathClashSource,covered,p,dots:[],walls:owned.walls,candidates,notes,wallIssues:resolved.issues,rawWallCount:raw.length,bottom,stocks,ownersEstimated:owned.estimated,turnOwner:null,turnEvidence:null};
 if(rings.length===1){draft.turnOwner=rings[0];draft.turnEvidence='현재 말의 차례 고리';}
 else if(!rings.length&&dots.length&&bottom!==null&&!notes.length&&!resolved.issues.length)try{
  // Hints are violet for both sides, so ownership comes only from legality.
  const state=checkedSnapshot(snapshotFromDraft(draft,{bottom,turn:0})),seen=dots.map(d=>`${d.x}:${d.y}`).sort().join();
  const matches=[0,1].filter(t=>moves(state,t).map(m=>bottom===1?`${8-m.x}:${8-m.y}`:`${m.x}:${m.y}`).sort().join()===seen);
  if(matches.length===1){draft.turnOwner=matches[0];draft.turnEvidence='이동 점과 합법 이동 일치';}
 }catch{}
 return draft;
}
export function pathClashContext(draft,fixedBottom){
 const bottom=fixedBottom??draft.bottom,relative=draft.turnOwner===null||bottom==null?null:draft.turnOwner===bottom?'self':'opponent';
 return {bottom:draft.bottom,reason:draft.bottom===null?'위·아래 목표선의 색을 확정하지 못했습니다.':'위쪽 목표선 색으로 내 진영을 확인했습니다.',relative,turnConflict:false,turn:draft.turnOwner,moveCount:null,moveEvidence:[],evidence:draft.turnEvidence?[{pathclash:draft.turnEvidence}]:[],diagnostic:{stocks:draft.stocks},turnReason:relative===null?'차례 표시 판독 실패 · 말 둘레의 차례 고리를 확인하세요.':`${relative==='self'?'내':'상대'} 차례 · ${draft.turnEvidence}`};
}
