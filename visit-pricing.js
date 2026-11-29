import {getVisitPolicies} from './training-shifts.js';
import {ProblemError,solveProblem} from './percentage-engine.js';

// Adapt trusted authored visits into strict forward problems. Conditions and
// their order must agree with the same shift-local rules the player sees.
export function problemForVisit(visit) {
  const item=visit?.item;
  if(!item||typeof visit.id!=='string'||!['buy','sell'].includes(item.direction)) throw new ProblemError('visit','Invalid visit.');
  if(![1,2,3,4,5,6,7].includes(visit.skill)) throw new ProblemError('skill','Forward training skills only.');
  const policies=getVisitPolicies(visit);
  if(item.condition!==policies.map(p=>p.label).join(' → ')) throw new ProblemError('policy','Displayed conditions do not match ordered pricing policies.');
  const problem={skill:visit.skill,baseCents:item.baseCents,adjustments:policies.map(p=>({direction:p.direction,percent:p.percent}))};
  solveProblem(problem);
  return problem;
}
