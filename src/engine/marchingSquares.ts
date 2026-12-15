import type { Point } from './tracer.ts';
type Segment={a:Point;b:Point;used:boolean};
const key=(p:Point)=>`${Math.round(p.x*2)}:${Math.round(p.y*2)}`;
export function traceFilledContours(mask:Uint8Array,width:number,height:number,minPoints=8):Point[][]{
  const at=(x:number,y:number)=>x<0||y<0||x>=width||y>=height?0:mask[y*width+x]!;
  const segments:Segment[]=[];
  for(let y=-1;y<height;y++)for(let x=-1;x<width;x++){
    const tl=at(x,y),tr=at(x+1,y),br=at(x+1,y+1),bl=at(x,y+1),code=tl|(tr<<1)|(br<<2)|(bl<<3);if(code===0||code===15)continue;
    const top={x:x+.5,y},right={x:x+1,y:y+.5},bottom={x:x+.5,y:y+1},left={x,y:y+.5};
    const add=(a:Point,b:Point)=>segments.push({a,b,used:false});
    switch(code){
      case 1:add(top,left);break;
      case 2:add(top,right);break;
      case 3:add(left,right);break;
      case 4:add(right,bottom);break;
      case 5:add(top,left);add(right,bottom);break;
      case 6:add(top,bottom);break;
      case 7:add(left,bottom);break;
      case 8:add(bottom,left);break;
      case 9:add(top,bottom);break;
      case 10:add(top,right);add(bottom,left);break;
      case 11:add(right,bottom);break;
      case 12:add(left,right);break;
      case 13:add(top,right);break;
      case 14:add(top,left);break;
    }
  }
  const adjacency=new Map<string,number[]>();segments.forEach((s,i)=>{for(const p of [s.a,s.b]){const k=key(p);const list=adjacency.get(k)??[];list.push(i);adjacency.set(k,list);}});
  const contours:Point[][]=[];
  while(true){
    const first=segments.findIndex(s=>!s.used);if(first<0)break;
    const s0=segments[first]!,startKey=(adjacency.get(key(s0.a))?.length===1)?key(s0.a):key(s0.b),start=startKey===key(s0.a)?s0.a:s0.b;
    let current=start,segmentIndex=first;const points:Point[]=[start];let safety=0;
    while(safety++<=segments.length+1){const seg=segments[segmentIndex]!;if(seg.used)break;seg.used=true;const next=key(seg.a)===key(current)?seg.b:seg.a;points.push(next);if(key(next)===key(start))break;const candidate=(adjacency.get(key(next))??[]).find(i=>!segments[i]!.used);if(candidate===undefined)break;current=next;segmentIndex=candidate;}
    if(points.length>=minPoints&&key(points[0]!)===key(points.at(-1)!))contours.push(points);
  }
  return contours;
}
