import {getVisitPolicy} from './training-shifts.js';
import {ProblemError,solveProblem} from './percentage-engine.js';

// PR03 demo adapter. Later receipt/invoice and multi-condition scenarios get
// a broader validator; nothing here settles a transaction or mutates inventory.
export function problemForVisit(visit) {
  const item=visit?.item;
  if(!item||typeof visit.id!=='string'||!['buy','sell'].includes(item.direction)) throw new ProblemError('visit','Invalid demonstration visit.');
  if(![1,2,3,4].includes(visit.skill)) throw new ProblemError('skill','Demonstration visits require a single-adjustment skill.');
  const policy=getVisitPolicy(visit);
  if(item.condition!==policy.label) throw new ProblemError('policy','Displayed condition does not match pricing policy.');
  const problem={skill:visit.skill,baseCents:item.baseCents,adjustments:[{direction:policy.direction,percent:policy.percent}]};
  solveProblem(problem);
  return problem;
}
