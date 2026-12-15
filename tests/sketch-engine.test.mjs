import test from 'node:test';
import assert from 'node:assert/strict';
import { sobelEdges } from '../src/engine/preprocess.ts';
import { traceContours } from '../src/engine/tracer.ts';
import { simplifyRdp } from '../src/engine/simplify.ts';
import { convexHull, normalizedHitbox } from '../src/engine/hitbox.ts';
import { drawCss, exportHitbox, svgDocument } from '../src/engine/exporters.ts';

test('Sobel marks a vertical luminance boundary as edges', () => {
  const width = 9, height = 9, rgba = new Uint8ClampedArray(width * height * 4);
  for (let y=0;y<height;y++) for(let x=0;x<width;x++){const i=(y*width+x)*4,v=x<4?0:255;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255;}
  const result=sobelEdges(rgba,width,height,40);
  assert.ok(result.edgePixels > 0);
  assert.equal(result.edges.length,width*height);
});
test('contour tracing returns connected lines and filters isolated noise', () => {
  const w=12,h=12,map=new Uint8Array(w*h); for(let x=1;x<10;x++) map[4*w+x]=1; map[10*w+10]=1;
  const paths=traceContours(map,w,h,5); assert.equal(paths.length,1); assert.ok(paths[0].length>=8);
});
test('RDP removes points close to a straight line', () => {
  const result=simplifyRdp([{x:0,y:0},{x:1,y:.1},{x:2,y:0},{x:3,y:0}],.5);
  assert.deepEqual(result,[{x:0,y:0},{x:3,y:0}]);
});
test('monotone-chain convex hull excludes interior points and normalizes coordinates', () => {
  const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10},{x:5,y:5}];
  assert.equal(convexHull(points).length,4);
  assert.equal(normalizedHitbox(points,11,11).points.length,4);
  assert.deepEqual(JSON.parse(exportHitbox([points],11,11)).points[0],{x:0,y:0});
});
test('SVG and CSS exporters generate usable draw-animation assets', () => {
  const paths=[[{x:0,y:0},{x:10,y:10}]], svg=svgDocument(paths,20,20), css=drawCss(paths,20,20);
  assert.match(svg,/<svg/); assert.match(svg,/<path .*d=/); assert.match(css,/animation:draw/); assert.match(css,/@keyframes draw/);
});
