import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanDisplay, familyOf, makeKey, prettify, stripModelNoise } from '../src/normalize.ts';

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

test('BMW series and Mercedes classes', () => {
  assert.equal(familyOf('BMW', '320D XDRIVE'), '3-sarja');
  assert.equal(familyOf('BMW', 'M 550D XDRIVE'), '5-sarja');
  assert.equal(familyOf('BMW', 'X3 XDRIVE30E'), 'X3');
  assert.equal(familyOf('BMW', 'M3'), 'M3');
  assert.equal(familyOf('BMW', '1502'), undefined);
  assert.equal(familyOf('Mercedes-Benz', 'C 200 CDI'), 'C');
  assert.equal(familyOf('Mercedes-Benz', 'GLC 300 E 4MATIC'), 'GLC');
  assert.equal(familyOf('Mercedes-Benz', 'AMG CLA 45 S'), 'CLA');
  assert.equal(familyOf('Mercedes-Benz', 'EQC 400 4MATIC'), 'EQC');
  assert.equal(familyOf('Toyota', 'COROLLA'), undefined);
});

test('prettify keeps acronyms and model codes', () => {
  assert.equal(prettify('COROLLA VERSO'), 'Corolla Verso');
  assert.equal(prettify('T-ROC'), 'T-ROC');
  assert.equal(prettify('RAV4'), 'RAV4');
  assert.equal(prettify('GOLF GTI'), 'Golf GTI');
});
