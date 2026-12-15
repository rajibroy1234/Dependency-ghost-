import test from 'node:test';
import assert from 'node:assert/strict';
import { bilateralFilter, posterizeColors, createXdogInk, composeIllustration } from '../src/engine/npr.ts';
import { traceFilledContours } from '../src/engine/marchingSquares.ts';
import { simplifyRdp } from '../src/engine/simplify.ts';
import { convexHull, normalizedHitbox } from '../src/engine/hitbox.ts';
import { drawCss, exportHitbox, filledSvgDocument } from '../src/engine/exporters.ts';

function image(width,height,fn){const data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const p=(y*width+x)*4,[r,g,b]=fn(x,y);data[p]=r;data[p+1]=g;data[p+2]=b;data[p+3]=255;}return data;}
test('bilateral filter reduces nearby noise without washing out a high-contrast boundary',()=>{
  const src=image(9,5,(x,y)=>{const v=x<4?25:225;return [v+((x*y)%9-4),v,v];});const filtered=bilateralFilter(src,9,5);
  assert.ok(filtered[(2*9+3)*4]<70);assert.ok(filtered[(2*9+5)*4]>180);
});
test('cel posterizer reduces a colorful raster to at most five flat colors',()=>{
  const src=image(12,8,(x,y)=>[(x*23+y*7)%256,(y*37+x*3)%256,(x*11+y*29)%256]);const poster=posterizeColors(src,12,8,5);const colors=new Set();for(let i=0;i<poster.length;i+=4)colors.add(`${poster[i]},${poster[i+1]},${poster[i+2]}`);assert.ok(colors.size<=5);
});
test('XDoG finds ink around a flat dark object and creates a usable binary mask',()=>{
  const src=image(40,40,(x,y)=>x>=12&&x<=27&&y>=10&&y<=29?[35,38,42]:[245,242,232]);const ink=createXdogInk(bilateralFilter(src,40,40),40,40,55);
  assert.ok(ink.inkPixels>0);assert.ok(ink.inkPixels<1600*.2,'uniform flat areas should not become ink blobs');assert.equal(ink.mask.length,1600);assert.ok(ink.pixels.length===1600*4);
});
test('Marching Squares closes the filled boundary of a synthetic ink region',()=>{
  const w=14,h=14,mask=new Uint8Array(w*h);for(let y=4;y<10;y++)for(let x=3;x<11;x++)mask[y*w+x]=1;
  const contours=traceFilledContours(mask,w,h,6);assert.equal(contours.length,1);assert.deepEqual(contours[0][0],contours[0].at(-1));assert.ok(contours[0].length>=8);
});
test('RDP removes points close to a straight line',()=>{
  const result=simplifyRdp([{x:0,y:0},{x:1,y:.1},{x:2,y:0},{x:3,y:0}],.5);assert.deepEqual(result,[{x:0,y:0},{x:3,y:0}]);
});
test('convex hull excludes interior points and normalizes coordinates',()=>{
  const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10},{x:5,y:5}];assert.equal(convexHull(points).length,4);assert.equal(normalizedHitbox(points,11,11).points.length,4);assert.deepEqual(JSON.parse(exportHitbox([points],11,11)).points[0],{x:0,y:0});
});
test('color compositing, filled SVG, and CSS draw animation export correctly',()=>{
  const poster=new Uint8ClampedArray([220,120,70,255]),ink=new Uint8ClampedArray([0,0,0,255]);assert.deepEqual([...composeIllustration(poster,ink,1,1)],[20,21,27,255]);
  const path=[[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:0}]],svg=filledSvgDocument(path,20,20),css=drawCss(path,20,20);assert.match(svg,/fill-rule="evenodd"/);assert.match(svg,/ Z/);assert.match(css,/@keyframes draw/);
});
