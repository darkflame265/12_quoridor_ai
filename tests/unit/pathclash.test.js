import test from 'node:test';
import assert from 'node:assert/strict';
import {detectPathClash,recognizePathClash,pathClashContext,assignWallOwners} from '../../src/capture/pathclash.js';
import {automaticResyncSnapshot} from '../../src/capture/screen-resync.js';
import {pathClashFixture} from '../fixtures/pathclash-screen.mjs';
import {screenFixture} from '../fixtures/screen-board.mjs';
function read(options,extra){const image=pathClashFixture(options),found=detectPathClash(image);assert.equal(found.length,1);const draft=recognizePathClash(image,found[0].rect,{gap:found[0].gap,...extra});return {draft,source:pathClashContext(draft)};}
const keys=walls=>walls.map(w=>`${w.o}:${w.x}:${w.y}:${w.owner}`).sort();
const layout=[{x:1,y:2,o:'h',seat:0},{x:3,y:2,o:'h',seat:1},{x:2,y:2,o:'v',seat:0},{x:6,y:5,o:'v',seat:1,latest:true}];
test('start position is applied automatically at several capture sizes',()=>{
 for(const scale of [.56,.8,1.17,1.7]){
  const {draft,source}=read({scale}),s=automaticResyncSnapshot({draft,source,automaticGrid:true,autoSide:true,autoTurn:true});
  assert.equal(source.bottom,1);assert.equal(source.relative,'self');assert.deepEqual(s.p,[{x:4,y:8},{x:4,y:0}]);assert.deepEqual(s.left,[10,10]);assert.equal(s.turn,1);
 }
});
test('rotated board takes the side from goal lines, not from fixed tile tints',()=>{
 const {source}=read({rotated:true,pawns:[{x:4,y:0},{x:4,y:8}],turn:0});assert.equal(source.bottom,0);assert.equal(source.relative,'opponent');
});
test('old board is not mistaken for PathClash',()=>assert.deepEqual(detectPathClash(screenFixture()),[]));
test('neutral walls are placed exactly and tracked owners are preserved',()=>{
 const known=layout.slice(0,3).map(w=>({...w,owner:1-w.seat})),{draft}=read({walls:layout,turn:0},{knownWalls:known});
 assert.deepEqual(draft.notes,[]);assert.deepEqual(keys(draft.walls),keys(layout.map(w=>({...w,owner:1-w.seat}))));assert.equal(draft.ownersEstimated,false);
});
test('joining mid-game keeps each remaining count and reports estimated owners',()=>{
 const {draft}=read({walls:layout});assert.deepEqual(draft.stocks,[8,8]);assert.equal(draft.ownersEstimated,true);
 assert.deepEqual([0,1].map(t=>draft.walls.filter(w=>w.owner===t).length),[2,2]);assert.equal(draft.walls.find(w=>w.x===6).owner,0);
});
test('hover previews are not walls and hidden cards block a guess',()=>{
 assert.equal(read({preview:{x:4,y:4,o:'h'}}).draft.walls.length,0);
 assert.match(read({walls:layout,cards:false}).draft.notes.join(),/남은 벽 수/);
 assert.ok(assignWallOwners([{x:0,y:0,o:'h'}],{stocks:[10,10]}).issue);
});
test('missing ring falls back only to the exact legal move set',()=>{
 const dots=[{x:3,y:8},{x:5,y:8},{x:4,y:7}];
 assert.equal(read({ring:false,dots}).source.relative,'self');
 assert.equal(read({ring:false,dots:dots.slice(1)}).source.relative,null);
 assert.equal(read({ring:false}).source.relative,null);
});
test('exhausted stocks are inferred when all twenty walls are placed',()=>{
 const walls=Array.from({length:20},(_,i)=>({x:i%8,y:i,o:'h'}));const r=assignWallOwners(walls);assert.equal(r.issue,null);assert.equal(r.walls.filter(w=>w.owner===0).length,10);
});
test('avatar icons never replace short wall counters',()=>{
 const spots=Array.from({length:18},(_,i)=>({x:(i%4)*2,y:i>>2,o:'h'}));
 for(const scale of [.8,1.17,2])for(const [violet,cyan]of [[2,10],[2,7],[1,10],[0,6],[10,2],[7,1],[2,2],[3,2]]){
  const walls=spots.slice(0,20-violet-cyan).map((w,i)=>({...w,seat:i<10-violet?0:1})),{draft}=read({scale,walls});
  assert.deepEqual(draft.notes,[],`${violet}/${cyan} at ${scale}: ${draft.stocks}`);
  assert.deepEqual([0,1].map(t=>10-draft.walls.filter(w=>w.owner===t).length),[cyan,violet]);
 }
});
test('a red preview over an installed wall is reported as covered, not as a removed wall',()=>{
 const covered=read({walls:layout,preview:{x:1,y:2,o:'h',invalid:true}}).draft;
 assert.equal(covered.covered,true);assert.match(covered.notes.join(),/미리보기/);
 assert.equal(read({walls:layout}).draft.covered,false);
 assert.equal(read({walls:layout,preview:{x:4,y:6,o:'h'}}).draft.covered,false);
});
