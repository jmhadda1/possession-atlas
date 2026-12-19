export type RotationScale={rotation_share?:number;absence_novelty?:number;replacement_penalty?:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function scaledInjuryPoints(full:number,statusWeight:number,rotation?:RotationScale|null){
 const rotationFactor=rotation?clamp(.08+.92*Number(rotation.rotation_share??0),.08,1):.78;
 const novelty=rotation?.absence_novelty??1;const replacement=rotation?.replacement_penalty??.78;
 return full*statusWeight*rotationFactor*novelty*replacement;
}
