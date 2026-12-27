import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { canonicalModel, loadMappings, parseMappings } from '../src/normalize.ts';

const valid = () => ({
  'make-aliases.csv': 'key,make\nTOYOTA,Toyota\n',
  'model-overrides.csv': 'make,key,model\nToyota,QASHQAI+2,Qashqai+2\n',
  'excluded-makes.csv': 'make,reason\nExcluded,reason\n',
  'model-families.csv': 'make,model,family\nToyota,Example,Family\n',
  'model-rules.csv': 'make,pattern,replacement,targetMake\nToyota, OLD,,\nToyota,^NEW,FINAL,\n',
});

test('current mapping files are valid', () => {
  loadMappings('data');
});

test('mapping validation reports file and line', () => {
  const cases: [string, string, RegExp][] = [
    ['make-aliases.csv', 'wrong,header\n', /:1:.*header/],
    ['make-aliases.csv', 'key,make\nKEY,Make,extra\n', /:2:.*fields/],
    ['model-rules.csv', 'make,pattern,replacement,targetMake\nToyota,OLD,\n', /:2: expected 4 fields/],
    ['make-aliases.csv', 'key,make\n"KEY",Make\n', /:2:.*quotes/],
    ['make-aliases.csv', 'key,make\nkey,Make\n', /:2:.*key/],
    ['make-aliases.csv', 'key,make\nKEY,Make\nKEY,Make\n', /:3:.*duplicate/],
    ['make-aliases.csv', 'key,make\nKEY,Excluded\n', /:2:.*excluded/],
    ['model-overrides.csv', 'make,key,model\nToyota,lower,Name\n', /:2:.*key/],
    ['model-overrides.csv', 'make,key,model\nToyota,KEY,Name\nToyota,KEY,Other\n', /:3:.*duplicate/],
    ['model-overrides.csv', 'make,key,model\nExcluded,KEY,Name\n', /:2:.*excluded/],
    ['model-overrides.csv', 'make,key,model\nToyota ,KEY,Name\n', /:2:.*trimmed/],
    ['excluded-makes.csv', 'make,reason\nExcluded,a\nExcluded,b\n', /:3:.*duplicate/],
    ['model-rules.csv', 'make,pattern,replacement,targetMake\nToyota,[,,\n', /:2:.*regular expression/],
    ['model-rules.csv', 'make,pattern,replacement,targetMake\nToyota,ABC,,Excluded\n', /:2:.*excluded/],
    ['model-rules.csv', 'make,pattern,replacement,targetMake\nTOYOTA,ABC,,\n', /:2:.*conflicts/],
    ['model-families.csv', 'make,model,family\nToyota,Solo,Runner\nToyota,SOLO,Other\n', /:3:.*conflicting/],
    ['model-families.csv', 'make,model,family\nToyota,A,Runner\nToyota,B,RUNNER\n', /:3:.*spelling/],
    ['model-families.csv', 'make,model,family\nToyota,A,Runner\nToyota,Runner,Other\n', /:3:.*conflicts/],
    ['model-families.csv', 'make,model,family\nTOYOTA,A,Runner\n', /:2:.*conflicts/],
  ];
  for (const [file, contents, error] of cases) {
    assert.throws(
      () => parseMappings({ ...valid(), [file]: contents }),
      (e: Error) => {
        assert.match(e.message, new RegExp(file.replace('.', '\\.') + error.source));
        return true;
      },
    );
  }
});

test('reports the missing mapping file by name', () => {
  const files: Record<string, string> = valid();
  delete files['model-families.csv'];
  assert.throws(() => parseMappings(files), /model-families\.csv: missing required mapping file/);
});

test('rules preserve whitespace, empty fields and order', () => {
  const maps = parseMappings(valid());
  const rule = maps.modelRules.get('Toyota')?.[0];
  assert.ok(rule);
  assert.equal(rule.replacement, '');
  assert.equal(Object.hasOwn(rule, 'targetMake'), false);
  assert.deepEqual(canonicalModel(maps, 'Toyota', 'NEW OLD'), { make: 'Toyota', key: 'FINAL' });
  assert.deepEqual(canonicalModel(maps, 'Toyota', 'NEWOLD'), { make: 'Toyota', key: 'FINALOLD' });
  assert.equal(maps.modelOverrides.get('Toyota|QASHQAI+2'), 'Qashqai+2');
});
