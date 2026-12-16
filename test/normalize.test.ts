import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanDisplay, makeKey, prettify, stripModelNoise } from '../src/normalize.ts';

test('make spellings share a key', () => {
  assert.equal(makeKey('Volkswagen, VW'), 'VOLKSWAGENVW');
  assert.equal(makeKey('LAND-ROVER'), makeKey('Land Rover'));
  assert.equal(makeKey('Pössl'), 'POSSL');
});

test('strips make prefix and legacy body prefix', () => {
  assert.equal(stripModelNoise('TOYOTA COROLLA', 'Toyota'), 'COROLLA');
  assert.equal(stripModelNoise('4D OCTAVIA', 'Skoda'), 'OCTAVIA');
  assert.equal(cleanDisplay('Toyota Corolla', 'Toyota'), 'Corolla');
});

test('prettify keeps acronyms and model codes', () => {
  assert.equal(prettify('COROLLA VERSO'), 'Corolla Verso');
  assert.equal(prettify('T-ROC'), 'T-ROC');
  assert.equal(prettify('RAV4'), 'RAV4');
  assert.equal(prettify('GOLF GTI'), 'Golf GTI');
});
