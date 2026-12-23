import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { composeHeadline, composePricePageTitle, composeSeoTitle } from '../src/lib/headline.mjs';
const input={brand:'Waves',product:'Plate',category:'Reverb',tagline:null,off:80};
test('live, ended, free and tagline headlines follow state',()=>{
  assert.equal(composeHeadline({...input,state:'live'}),'Waves Plate reverb is 80% off');
  assert.equal(composeHeadline({...input,state:'ended'}),'Waves Plate reverb: price history and last sale');
  assert.equal(composeHeadline({...input,state:'free'}),'Waves Plate reverb is free');
  assert.equal(composeHeadline({...input,state:'live',tagline:'A plate reverb'}),'A plate reverb: Waves Plate is 80% off');
  assert.equal(composeSeoTitle({...input,state:'ended'}),'Waves Plate Sale Recap: Last Deal & Current Price');
});

test('ended deal and price page titles differ for the same product slug', () => {
  const dealTitle = composeSeoTitle({ brand: 'FabFilter', product: 'Pro-L 2', state: 'ended' });
  const priceTitle = composePricePageTitle('FabFilter Pro-L 2', 'PluginDrop');
  assert.notEqual(dealTitle, priceTitle);
  assert.notEqual(dealTitle, priceTitle.replace(/ \| PluginDrop$/, ''));
});
