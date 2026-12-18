import {photoDimensions,prepareProfilePhoto} from '@/lib/profile/photo-client';
export async function prepareSchoolPicture(file:File,crop:boolean){
 if(crop)return prepareProfilePhoto(file);
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>10485760)throw Error('Choose a JPEG, PNG or still WebP up to 10 MiB.');
 photoDimensions(new Uint8Array(await file.arrayBuffer()));const source=URL.createObjectURL(file);
 try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error('Export this image as a JPEG or PNG and try again.'));img.src=source;});const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w>8192||h>8192||w*h>32000000)throw Error('Image dimensions exceed the supported limit.');const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image preparation is unavailable.');const scale=Math.min(512/w,512/h);ctx.drawImage(img,(512-w*scale)/2,(512-h*scale)/2,w*scale,h*scale);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('Image preparation failed.')),'image/png'));return new File([blob],'school-picture.png',{type:'image/png'});}finally{URL.revokeObjectURL(source);}
}
