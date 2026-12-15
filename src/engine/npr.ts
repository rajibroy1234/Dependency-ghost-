export type Illustration = { width:number; height:number; filtered:Uint8ClampedArray; posterized:Uint8ClampedArray; ink:Uint8ClampedArray; composite:Uint8ClampedArray; inkMask:Uint8Array; inkPixels:number };
const clamp=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v));
function luma(r:number,g:number,b:number){return .299*r+.587*g+.114*b;}
export function bilateralFilter(rgba:Uint8ClampedArray,width:number,height:number,spatialSigma=1.7,rangeSigma=34):Uint8ClampedArray{
  const out=new Uint8ClampedArray(rgba.length),radius=2,spatial:number[]=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)spatial.push(Math.exp(-(dx*dx+dy*dy)/(2*spatialSigma*spatialSigma)));
  const rangeDenom=2*rangeSigma*rangeSigma;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=(y*width+x)*4,baseY=luma(rgba[p]!,rgba[p+1]!,rgba[p+2]!);let rr=0,gg=0,bb=0,ws=0,k=0;
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++,k++){
      const xx=Math.max(0,Math.min(width-1,x+dx)),yy=Math.max(0,Math.min(height-1,y+dy)),q=(yy*width+xx)*4;
      const diff=luma(rgba[q]!,rgba[q+1]!,rgba[q+2]!)-baseY,w=spatial[k]!*Math.exp(-(diff*diff)/rangeDenom);
      rr+=rgba[q]!*w;gg+=rgba[q+1]!*w;bb+=rgba[q+2]!*w;ws+=w;
    }
    out[p]=rr/ws;out[p+1]=gg/ws;out[p+2]=bb/ws;out[p+3]=rgba[p+3]!;
  }
  return out;
}
export function posterizeColors(rgba:Uint8ClampedArray,width:number,height:number,levels=5):Uint8ClampedArray{
  const pixels=width*height,k=Math.max(2,Math.min(8,levels)),centers:number[][]=[];
  const sorted=Array.from({length:pixels},(_,i)=>i).sort((a,b)=>luma(rgba[a*4]!,rgba[a*4+1]!,rgba[a*4+2]!)-luma(rgba[b*4]!,rgba[b*4+1]!,rgba[b*4+2]!));
  for(let c=0;c<k;c++){const i=sorted[Math.floor((c+.5)*pixels/k)]!*4;centers.push([rgba[i]!,rgba[i+1]!,rgba[i+2]!]);}
  const assignments=new Uint8Array(pixels);
  for(let pass=0;pass<5;pass++){
    const sums=Array.from({length:k},()=>[0,0,0,0]);
    for(let i=0;i<pixels;i++){const p=i*4,r=rgba[p]!,g=rgba[p+1]!,b=rgba[p+2]!;let best=0,dist=Infinity;for(let c=0;c<k;c++){const z=centers[c]!,dr=r-z[0]!,dg=g-z[1]!,db=b-z[2]!,d=dr*dr*.9+dg*dg+db*db*.8;if(d<dist){dist=d;best=c;}}assignments[i]=best;const s=sums[best]!;s[0]+=r;s[1]+=g;s[2]+=b;s[3]++;}
    for(let c=0;c<k;c++){const s=sums[c]!;if(s[3])centers[c]=[s[0]/s[3],s[1]/s[3],s[2]/s[3]];}
  }
  const out=new Uint8ClampedArray(rgba.length);for(let i=0;i<pixels;i++){const p=i*4,c=centers[assignments[i]!]!;out[p]=c[0];out[p+1]=c[1];out[p+2]=c[2];out[p+3]=rgba[p+3]!;}return out;
}
function blur(gray:Float32Array,width:number,height:number,sigma:number):Float32Array{
  const radius=Math.ceil(sigma*2),kernel:number[]=[];let total=0;for(let i=-radius;i<=radius;i++){const v=Math.exp(-(i*i)/(2*sigma*sigma));kernel.push(v);total+=v;}for(let i=0;i<kernel.length;i++)kernel[i]/=total;
  const temp=new Float32Array(gray.length),out=new Float32Array(gray.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){let v=0;for(let d=-radius;d<=radius;d++)v+=gray[y*width+Math.max(0,Math.min(width-1,x+d))]!*kernel[d+radius]!;temp[y*width+x]=v;}
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){let v=0;for(let d=-radius;d<=radius;d++)v+=temp[Math.max(0,Math.min(height-1,y+d))*width+x]!*kernel[d+radius]!;out[y*width+x]=v;}return out;
}
export function createXdogInk(rgba:Uint8ClampedArray,width:number,height:number,sensitivity=48):{pixels:Uint8ClampedArray;mask:Uint8Array;inkPixels:number}{
  const gray=new Float32Array(width*height);for(let i=0,p=0;i<gray.length;i++,p+=4)gray[i]=luma(rgba[p]!,rgba[p+1]!,rgba[p+2]!)/255;
  const small=blur(gray,width,height,.8),large=blur(gray,width,height,1.6),tau=1,epsilon=-.045+clamp(sensitivity/100)*.04,phi=24;
  const pixels=new Uint8ClampedArray(width*height*4),mask=new Uint8Array(width*height);let inkPixels=0;
  for(let i=0,p=0;i<gray.length;i++,p+=4){const dog=small[i]!-tau*large[i]!,response=dog>=epsilon?1:1+Math.tanh(phi*(dog-epsilon));const strength=clamp((.94-response)*4.4);const binary=strength>.46?1:0;mask[i]=binary;if(binary)inkPixels++;const v=Math.round((1-strength)*255);pixels[p]=pixels[p+1]=pixels[p+2]=v;pixels[p+3]=255;}
  return{pixels,mask,inkPixels};
}
export function composeIllustration(posterized:Uint8ClampedArray,ink:Uint8ClampedArray,width:number,height:number):Uint8ClampedArray{
  const out=new Uint8ClampedArray(posterized.length);for(let i=0;i<width*height;i++){const p=i*4,a=1-ink[p]!/255;out[p]=posterized[p]!*(1-a)+20*a;out[p+1]=posterized[p+1]!*(1-a)+21*a;out[p+2]=posterized[p+2]!*(1-a)+27*a;out[p+3]=255;}return out;
}
export function createIllustration(rgba:Uint8ClampedArray,width:number,height:number,sensitivity=48,levels=5):Illustration{
  const filtered=bilateralFilter(rgba,width,height),posterized=posterizeColors(filtered,width,height,levels),{pixels:ink,mask:inkMask,inkPixels}=createXdogInk(filtered,width,height,sensitivity),composite=composeIllustration(posterized,ink,width,height);
  return{width,height,filtered,posterized,ink,composite,inkMask,inkPixels};
}
