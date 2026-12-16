export const MAX_PDF_BYTES=600*1024;
const hashPattern=/^[a-f0-9]{64}$/;
function isPdf(bytes){return bytes.length>=8&&String.fromCharCode(...bytes.subarray(0,5))==='%PDF-';}
function encode(data){let s='';for(let i=0;i<data.length;i+=0x4000)s+=String.fromCharCode(...data.subarray(i,i+0x4000));return btoa(s);}
async function digest(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)), x=>x.toString(16).padStart(2,'0')).join('');}
function safeName(name){return String(name??'').split(/[\\/]/).at(-1).replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/^\.+/,'').slice(0,120)||'tiquet.pdf';}
export async function makePdfRecord(bytes, name){
 if(!(bytes instanceof Uint8Array)||bytes.length>MAX_PDF_BYTES||!isPdf(bytes))throw Error('pdf-invalid');
 return {id:await digest(bytes),name:safeName(name),size:bytes.length,encoded:encode(bytes)};
}
export async function restorePdf(record){
 if(!hashPattern.test(record?.id)||!Number.isSafeInteger(record.size)||record.size<8||record.size>MAX_PDF_BYTES||typeof record.encoded!=='string'||record.encoded.length!==4*Math.ceil(record.size/3))throw Error('pdf-invalid');
 const bytes=Uint8Array.from(atob(record.encoded), c=>c.charCodeAt(0));
 if(bytes.length!==record.size||!isPdf(bytes)||await digest(bytes)!==record.id)throw Error('pdf-integrity');
 return bytes;
}
export function makeCreateRequest({projectId,owner,token,record}){
 if(!/^[a-z][a-z0-9-]{4,29}$/.test(projectId)||!/^[a-zA-Z0-9_-]{1,128}$/.test(owner)||!hashPattern.test(record?.id)||typeof token!=='string'||!token)throw Error('intake-config');
 return {url:`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/receiptInbox/${owner}/pending?documentId=${record.id}`,options:{
   method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
   body:JSON.stringify({fields:{encoded:{stringValue:record.encoded},name:{stringValue:record.name},size:{integerValue:String(record.size)}}})
 }};
}
