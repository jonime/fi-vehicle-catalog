import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { buildCatalog } from '../src/catalog.ts';

const sedan = '4D SEDAN C 220D-202121/269';
const suv = '5D 270CDI KOMBI AUTOMATIC-5-163113-4X4/282';

test('recovers validated Mercedes variants while retaining observed variants and filtering ineligible rows', async () => {
  const csv = [
    'ajoneuvoluokka;korityyppi;merkkiSelvakielinen;kayttoonottopvm;kaupallinenNimi;mallimerkinta',
    `M1;AA;Mercedes-Benz;19990101;C 220 d;${sedan}`,
    `M1;AA;Mercedes-Benz;19990101; ;${sedan}`,
    `M1;AA;Mercedes-Benz;19990101;E 220 CDI;${sedan}`,
    `M1G;AC;Mercedes-Benz;19990101;;${suv}`,
    'M1;AA;Mercedes-Benz;19990101;;4D SEDAN C 180-202018/269',
    'M1;AA;Mercedes-Benz;19990101;;4D SEDAN C 220D-202121/270',
    `M1;AA;BMW;19990101;;${sedan}`,
    `N1;AA;Mercedes-Benz;19990101;;${sedan}`,
    `M1;SA;Mercedes-Benz;19990101;;${sedan}`,
    `M1;AA;Mercedes-Benz;19490101;;${sedan}`,
  ].join('\n');
  const { makes, stats } = await buildCatalog(Readable.from([csv]), { mappingsDir: 'data', minVehicles: 1, minYear: 1950 });
  assert.equal(stats.noModel, 3);
  assert.deepEqual(
    makes.map(({ name }) => name),
    ['Mercedes-Benz'],
  );
  assert.deepEqual(
    makes[0].models.map(({ name, years }) => [name, years[0].vehicles]),
    [
      ['C 220 d', 2],
      ['E 220 CDI', 1],
      ['ML 270 CDI', 1],
    ],
  );
});
