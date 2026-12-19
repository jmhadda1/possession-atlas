export type RotationScale={rotation_share?:number;absence_novelty?:number;replacement_penalty?:number};
export type InjuryScaleBreakdown={points:number;rotation_factor:number;novelty_factor:number;replacement_factor:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

// V2.5.2b: rotation/replacement context should inform an absence without multiplying
// several harsh discounts together. A real star can still matter after a long absence,
// while fringe players stay tiny because their base value and rotation share are tiny.
export function injuryScaleBreakdown(full:number,statusWeight:number,rotation?:RotationScale|null):InjuryScaleBreakdown{
 const share=clamp(Number(rotation?.rotation_share??.72),0,1);
 const novelty=clamp(Number(rotation?.absence_novelty??1),0,1);
 const replacementPenalty=clamp(Number(rotation?.replacement_penalty??.72),0,1);
 const rotationFactor=rotation?clamp(.12+.88*Math.pow(share,.72),.12,1):.80;
 // Novelty measures how much of the absence is not already embedded in recent team form.
 // Keep a 50% floor because team aggregates never fully identify the missing player's value.
 const noveltyFactor=rotation?.absence_novelty===undefined?1:.50+.50*novelty;
 // replacement_penalty=1 means weak replacement, 0 means excellent replacement.
 // Even a strong backup does not reproduce a high-value starter perfectly.
 const replacementFactor=rotation?.replacement_penalty===undefined?.82:.65+.35*replacementPenalty;
 return {points:full*statusWeight*rotationFactor*noveltyFactor*replacementFactor,rotation_factor:rotationFactor,novelty_factor:noveltyFactor,replacement_factor:replacementFactor};
}
export function scaledInjuryPoints(full:number,statusWeight:number,rotation?:RotationScale|null){return injuryScaleBreakdown(full,statusWeight,rotation).points;}
