// The original appearance preparation, independent of the 1.0 application.
export async function prepare(file,avatar){
 if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>15*1024*1024)throw Error('请选择15MB以内的 PNG、JPG、WebP 或 GIF 图片。');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>40_000_000)throw Error('图片尺寸过大。');
  const canvas=document.createElement('canvas'),factor=Math.min(1,2560/Math.max(image.width,image.height));
  canvas.width=avatar?512:Math.round(image.width*factor);canvas.height=avatar?512:Math.round(image.height*factor);
  const ctx=canvas.getContext('2d');
  if(avatar){const side=Math.min(image.width,image.height);ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,512,512);}else ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const dataUrl=canvas.toDataURL('image/webp',.9);
  if(dataUrl.length>5*1024*1024*1.33)throw Error('图片处理后仍然过大，请选择较小的图片。');
  return dataUrl;
 }finally{URL.revokeObjectURL(url);}
}
