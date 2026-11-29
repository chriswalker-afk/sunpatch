import test from 'node:test';
import assert from 'node:assert/strict';
import {createTutorial,tutorialEvent,tutorialView} from '../tutorial.js';
import {VISITS} from '../visits.js';
const [milo,jun,nia,rafi]=VISITS;
const evt=(s,type,extra={},visit=milo)=>tutorialEvent(s,{type,...extra},visit);
test('guided walkthrough observes actual actions and does not skip incorrect results',()=>{
 let s=createTutorial();
 assert.equal(tutorialView(s,milo).target,'sprig');
 assert.strictEqual(evt(s,'inspect'),s);
 s=evt(s,'start');assert.equal(s.step,'inspect');
 s=evt(s,'inspect');assert.equal(s.step,'guide');
 assert.strictEqual(evt(s,'guide',{page:'supplies'}),s);
 s=evt(s,'guide',{page:'produce'});assert.equal(s.step,'multiplier');
 assert.match(tutorialView(s,milo).formula,/50%/);
 s=evt(s,'calculate');assert.equal(s.step,'calculator');
 assert.equal(tutorialView(s,milo).formula,'5 × 0.50 = ?');
 s=evt(s,'equals',{display:'3'});assert.equal(s.step,'calculator');assert.equal(s.attempted,true);
 s=evt(s,'equals',{display:'2.5',approx:true});assert.equal(s.step,'calculator');
 s=evt(s,'equals',{display:'2.5',approx:false});assert.equal(s.step,'till');
 s=evt(s,'settled');assert.equal(s.step,'success');
});
test('fade, optional full support and pause',()=>{
 let s=evt(createTutorial(),'start');
 s=evt(s,'visit',{index:1},jun);assert.equal(s.step,'inspect');
 s=evt(s,'inspect',{},jun);s=evt(s,'guide',{page:'supplies'},jun);
 assert.equal(tutorialView(s,jun).formula,'');
 s=evt(s,'calculate',{},jun);assert.equal(tutorialView(s,jun).formula,'');
 s=evt(s,'mental',{},jun);assert.equal(s.step,'till');
 s=evt(s,'visit',{index:2},nia);assert.equal(s.step,'offer');assert.equal(tutorialView(s,nia).target,null);
 s=evt(s,'start',{},nia);assert.equal(s.full,true);s=evt(s,'pause',{},nia);assert.equal(s.enabled,false);
 s=evt(s,'visit',{index:3},rafi);assert.equal(tutorialView(s,rafi).target,null);
 assert.equal(evt(s,'replay').level,0);
});
test('feedback follows real outcomes and guidance never blocks independent play',()=>{
 const start=createTutorial();const settled=evt(start,'settled');
 assert.equal(tutorialView(settled,milo,'settled').target,null);
 let s=evt(start,'start');s=evt(s,'mistake');assert.equal(s.step,'correct');
 assert.equal(tutorialView(s,milo).target,'till');
 s=evt(s,'failed');assert.equal(tutorialView(s,milo,'failed').target,null);
 s=evt(s,'complete');assert.equal(s.step,'finished');
});

test('pausing the very first visit clears the invitation highlight and can restart',()=>{
 let s=evt(createTutorial(),'start');s=evt(s,'pause');
 assert.equal(tutorialView(s,milo).target,null);assert.equal(s.enabled,false);
 s=evt(s,'start');assert.equal(tutorialView(s,milo).target,'item');
 s=evt(s,'inspect');s=evt(s,'guide',{page:'produce'});
 s=evt(s,'equals',{display:'2.5',approx:false});assert.equal(s.step,'till');
});
