import {doc,runTransaction} from 'firebase/firestore';
const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
export async function applyMovement(db,uid,{id,item,type,units}){
  if(![uid,id,item].every(valid) || !Number.isInteger(units) || units < 1 || units > 1000 ||
     !['purchase','finish'].includes(type) || (type==='finish' && units!==1)) throw new Error('invalid movement');
  const product=doc(db,'households',uid,'products',item);
  const event=doc(db,'households',uid,'movements',id);
  return runTransaction(db,async tx=>{
    const prior=await tx.get(event);
    if(prior.exists()){
      const old=prior.data();
      if(old.item!==item||old.type!==type||old.units!==units) throw new Error('movement id conflict');
      return 'duplicate';
    }
    const current=await tx.get(product);
    if(!current.exists()) throw new Error('unknown product');
    let {stock,inUse}=current.data();
    if(type==='purchase') stock+=units;
    else {
      if(inUse===0) throw new Error('no unit in use');
      inUse--;
      if(stock>0){stock--;inUse++;}
    }
    tx.update(product,{stock,inUse});
    tx.set(event,{item,type,units});
    return 'applied';
  });
}
