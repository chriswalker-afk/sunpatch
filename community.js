// Pure community policy: only genuine new errors and committed settlements count.
export const TRUST_POLICY=Object.freeze({opening:80,reward:2,penalty:10});
const clamp=n=>Math.max(0,Math.min(100,n));
export function createCommunity(){
  return {trust:TRUST_POLICY.opening,wrongAttempts:0,firstAttemptCorrect:0,
    currentMistakes:0,lastWrongCents:null,currentWrongCents:[],completedVisits:0,
    satisfiedCustomers:0,reassuredCustomers:0,customerMood:'welcome',communityEvents:[],failureReason:null};
}
export function trustBand(trust){
  return trust>=90?'thriving':trust>=60?'healthy':trust>=25?'struggling':'critical';
}
export function communityEvent(state,event){
  if(event.type==='next')return state.phase==='settled'?{...state,currentMistakes:0,lastWrongCents:null,currentWrongCents:[],customerMood:'welcome'}:state;
  if(!['incorrect','settled'].includes(event.type)||state.phase!=='trading'||!event.visitId)return state;
  if(state.communityEvents.some(e=>e.visitId===event.visitId&&e.type==='settled'))return state;
  if(event.type==='incorrect'&&!['too-low','too-high'].includes(event.direction))return state;
  const wrong=event.type==='incorrect';
  if(wrong&&(!Number.isSafeInteger(event.cents)||event.cents<0||state.currentWrongCents.includes(event.cents)))return state;
  const trust=clamp(state.trust+(wrong?-TRUST_POLICY.penalty:TRUST_POLICY.reward));
  const corrected=state.currentMistakes>0, failed=wrong&&trust===0&&!event.training;
  const reason=wrong?'incorrect-'+event.direction:corrected?'corrected':'first-attempt';
  const communityEvents=[...state.communityEvents,{visitId:event.visitId,type:event.type,reason,delta:trust-state.trust,trust}];
  if(wrong)return {...state,trust,communityEvents,wrongAttempts:state.wrongAttempts+1,
    currentMistakes:state.currentMistakes+1,lastWrongCents:event.cents,currentWrongCents:[...state.currentWrongCents,event.cents],
    customerMood:failed?'lost':'concerned',...(failed?{phase:'failed',failureReason:'trust'}:{})};
  return {...state,trust,communityEvents,completedVisits:state.completedVisits+1,
    firstAttemptCorrect:state.firstAttemptCorrect+(corrected?0:1),
    satisfiedCustomers:state.satisfiedCustomers+(corrected?0:1),
    reassuredCustomers:state.reassuredCustomers+(corrected?1:0),customerMood:corrected?'reassured':'satisfied'};
}
export function communitySummary(state){
  return {trust:state.trust,band:trustBand(state.trust),completed:state.completedVisits,
    firstAttemptCorrect:state.firstAttemptCorrect,satisfied:state.satisfiedCustomers,
    reassured:state.reassuredCustomers,mood:state.customerMood,wrongAttempts:state.wrongAttempts};
}
// Columns: too low, too high. Payment direction is the shop's action.
const reactions={
  milo:{
    buy:['Could you pay me a little more?','That payment is too generous.'],
    sell:['That charge seems too low.','That costs more than I expected.'],
    return:['I think my refund is too small.','That refund seems too generous.'],
    record:['That entry looks too low.','That entry looks too high.'],
    correct:'That’s fair. Thank you!',repaired:'Thanks for putting that right.'},
  jun:{
    buy:['I think I’m owed a little more.','You’re paying me too much.'],
    sell:['Have you charged me enough?','That charge seems rather steep.'],
    return:['Is my refund a little short?','That’s more refund than I expected.'],
    record:['The entry seems a little low.','The entry seems a little high.'],
    correct:'Brilliant! Thanks so much.',repaired:'Brilliant, sorted now!'},
  nia:{
    buy:['I can’t let it go for that.','No need to pay me that much.'],
    sell:['That seems too cheap.','That’s more than I expected to pay.'],
    return:['Could my refund be a bit more?','I think that refund is too much.'],
    record:['That figure seems too small.','That figure seems too large.'],
    correct:'Lovely. Thank you.',repaired:'Lovely, thanks for checking.'},
  rafi:{
    buy:['That payment seems a little low.','That payment is a bit generous.'],
    sell:['Are you charging enough?','That seems a little expensive.'],
    return:['I think the refund is short.','That refund seems too high.'],
    record:['Could that entry be higher?','Could that entry be lower?'],
    correct:'Perfect! See you again.',repaired:'Perfect, we’re all sorted.'}
};
export function customerReaction(customerId,direction,status,{errorDirection,corrected=false,failed=false}={}){
  const lines=reactions[customerId]||reactions.milo;
  if(failed)return 'Trust is gone. Let’s close for today.';
  if(status==='incorrect')return (lines[direction]||lines.record)[errorDirection==='too-low'?0:1];
  if(corrected)return lines.repaired;
  if(direction==='record')return 'Perfect. That fixes my records.';
  return lines.correct;
}
