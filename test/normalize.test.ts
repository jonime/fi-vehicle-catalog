import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalModel, cleanDisplay, fixDisplay, loadMappings, makeKey, modelKey, prettify, stripModelNoise } from '../src/normalize.ts';

const maps = loadMappings(new URL('../data', import.meta.url).pathname);
const canon = (make: string, model: string) => canonicalModel(maps, make, modelKey(model));

test('make spellings share a key', () => {
  assert.equal(makeKey('Volkswagen, VW'), 'VOLKSWAGENVW');
  assert.equal(makeKey('LAND-ROVER'), makeKey('Land Rover'));
  assert.equal(makeKey('Pössl'), 'POSSL');
});

test('make aliases cover confirmed forms and leave mixed-manufacturer labels alone', () => {
  const examples = [
    ['Datsun-Nissan', 'Nissan'],
    ['Lada-Vaz', 'Lada'],
    ['Ford-CNG-Technik', 'Ford'],
    ['GM Daewoo', 'Daewoo'],
    ['Adam Opel', 'Opel'],
    ['BWW', 'BMW'],
    ['Daimler-Benz', 'Mercedes-Benz'],
    ['DS Automobiles', 'DS'],
    ['Hundai', 'Hyundai'],
    ['LUCID', 'Lucid'],
    ['Lucid Motors', 'Lucid'],
    ['Lynk and Co', 'Lynk&Co'],
    ['Skida', 'Škoda'],
    ['Vaz', 'Lada'],
  ];
  for (const [raw, make] of examples) assert.equal(maps.makeAliases.get(makeKey(raw)), make);
  for (const raw of ['Daimler', 'DaimlerChrysler', 'Datsun', 'Niva', 'Polster']) {
    assert.equal(maps.makeAliases.get(makeKey(raw)), undefined);
  }
  assert.deepEqual(canon(maps.makeAliases.get('BWW')!, '520d xDrive'), canon('BMW', '520d xDrive'));
  assert.deepEqual(canon(maps.makeAliases.get('LYNKANDCO')!, 'Lynk and Co 01'), { make: 'Lynk&Co', key: '01' });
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

test('model rules collapse spec suffixes and generation codes', () => {
  assert.deepEqual(canon('Volkswagen', 'ID.4 PRO 4MOTION 210KW'), { make: 'Volkswagen', key: 'ID.4' });
  assert.deepEqual(canon('Volkswagen', 'ID. Buzz PRO KR 210 KW'), { make: 'Volkswagen', key: 'ID. BUZZ' });
  assert.deepEqual(canon('Volvo', 'XC40 T5, Twin Engine'), { make: 'Volvo', key: 'XC40' });
  assert.deepEqual(canon('Volvo', 'V40 (cross Country)'), { make: 'Volvo', key: 'V40 CROSS COUNTRY' });
  assert.deepEqual(canon('Opel', 'Astra-G-Caravan'), { make: 'Opel', key: 'ASTRA SPORTS TOURER' });
  assert.deepEqual(canon('Opel', 'Corsa-E'), { make: 'Opel', key: 'CORSA' });
  assert.deepEqual(canon('Škoda', 'Enyaq 85X'), { make: 'Škoda', key: 'ENYAQ' });
  assert.deepEqual(canon('Cupra', 'Born 170 KW 77/82 KWH'), { make: 'Cupra', key: 'BORN' });
});

test('model rules unify spellings without merging different models', () => {
  assert.equal(canon('Mercedes-Benz', 'B180CDI').key, 'B 180 CDI');
  assert.equal(canon('Mercedes-Benz', 'E 320 4-Matic').key, 'E 320 4MATIC');
  assert.equal(canon('Mercedes-Benz', 'Sprinter Kasten 316CDI A').key, 'SPRINTER');
  assert.equal(canon('Mercedes-Benz', 'Vito Tourer').key, 'VITO TOURER');
  assert.equal(canon('BMW', 'X1 xDRIVE 23d').key, 'X1 XDRIVE23D');
  assert.equal(canon('Audi', 'Q4 Sportback 45 e-tron').key, 'Q4 SPORTBACK E-TRON');
  assert.equal(canon('Audi', 'A6 Avant 220kW TFSI e').key, 'A6 AVANT');
  assert.equal(canon('Audi', 'A4 Avant').key, 'A4 AVANT');
  assert.equal(canon('Mazda', '6').key, 'MAZDA6');
  assert.equal(canon('Hyundai', 'i 30 CW').key, 'I30 CW');
  assert.equal(canon('Kia', 'KM').key, 'SPORTAGE');
});

test('model rules can move vehicles to another make and strip the make prefix', () => {
  assert.deepEqual(canon('Jaguar Land Rover Limited', 'Jaguar XE'), { make: 'Jaguar', key: 'XE' });
  assert.deepEqual(canon('Jaguar Land Rover Limited', 'I-PACE'), { make: 'Jaguar', key: 'I-PACE' });
  assert.deepEqual(canon('Jaguar Land Rover Limited', 'Range Rover Evoque'), { make: 'Land Rover', key: 'RANGE ROVER EVOQUE' });
  assert.deepEqual(canon('Seat', 'Cupra Leon'), { make: 'Cupra', key: 'LEON' });
  assert.deepEqual(canon('Audi', 'AUDI RS5'), { make: 'Audi', key: 'RS5' });
});

test('premium makes group into families', () => {
  assert.equal(canon('Porsche', 'Cayenne S e-hybrid').key, 'CAYENNE');
  assert.equal(canon('MINI', 'Cooper S Countryman ALL4').key, 'COUNTRYMAN');
  assert.equal(canon('Lexus', 'NX450H+').key, 'NX');
});

test('fixDisplay restores brand casing', () => {
  assert.equal(fixDisplay('X3 xDRIVE20d'), 'X3 xDrive20d');
  assert.equal(fixDisplay('X6 xDrive35I'), 'X6 xDrive35i');
  assert.equal(fixDisplay('Q4 E-TRON'), 'Q4 e-tron');
  assert.equal(fixDisplay('I30 CW'), 'i30 CW');
  assert.equal(fixDisplay('IX20'), 'ix20');
  assert.equal(fixDisplay('iX1 xDrive30'), 'iX1 xDrive30');
});
