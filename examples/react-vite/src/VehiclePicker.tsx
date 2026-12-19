import { useEffect, useState } from 'react';
import { createCatalogClient, type Dim, type MakeEntry, type YearEntry } from 'fi-vehicle-catalog';

const catalog = createCatalogClient({ baseUrl: `${import.meta.env.BASE_URL}vehicle-data` });

type Result<T> = { data: T } | { error: string };

const measurements: { key: Dim; label: string; unit: string }[] = [
  { key: 'length', label: 'Length', unit: 'mm' },
  { key: 'width', label: 'Width', unit: 'mm' },
  { key: 'height', label: 'Height', unit: 'mm' },
  { key: 'mass', label: 'Kerb mass', unit: 'kg' },
  { key: 'technicalMaxMass', label: 'Technical maximum mass', unit: 'kg' },
  { key: 'legalMaxMass', label: 'Legal maximum mass', unit: 'kg' },
];

function Dimensions({ entry }: { entry: YearEntry }) {
  return (
    <dl>
      {measurements.map(({ key, label, unit }) => {
        const measurement = entry.dimensions[key];
        return (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{measurement ? `${measurement.median} ${unit}` : 'Unavailable'}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function VehiclePicker() {
  const [makesResult, setMakesResult] = useState<Result<string[]>>();
  const [makeResult, setMakeResult] = useState<Result<MakeEntry>>();
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');

  useEffect(() => {
    let obsolete = false;
    catalog.makes().then(
      (data) => {
        if (!obsolete) setMakesResult({ data });
      },
      () => {
        if (!obsolete) setMakesResult({ error: 'Could not load vehicle makes.' });
      },
    );
    return () => {
      obsolete = true;
    };
  }, []);

  useEffect(() => {
    if (!make) return;
    let obsolete = false;
    catalog.make(make).then(
      (data) => {
        if (!obsolete) setMakeResult(data ? { data } : { error: 'Make unavailable in the catalog.' });
      },
      () => {
        if (!obsolete) setMakeResult({ error: `Could not load models for ${make}.` });
      },
    );
    return () => {
      obsolete = true;
    };
  }, [make]);

  const makes = makesResult && 'data' in makesResult ? makesResult.data : [];
  const models = makeResult && 'data' in makeResult ? makeResult.data.models : [];
  const years = models.find(({ name }) => name === model)?.years ?? [];
  const entry = years.find((item) => String(item.year) === year);
  const error = makesResult && 'error' in makesResult ? makesResult.error : makeResult && 'error' in makeResult ? makeResult.error : null;

  return (
    <main>
      <h1>Finnish vehicle catalog</h1>
      <p>Choose a vehicle to see the median measurements for its first-use year.</p>
      <div>
        <label htmlFor="make">Make</label>{' '}
        <select
          id="make"
          value={make}
          disabled={!makes.length}
          onChange={(event) => {
            setMake(event.target.value);
            setModel('');
            setYear('');
            setMakeResult(undefined);
          }}
        >
          <option value="">Select a make</option>
          {makes.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="model">Model</label>{' '}
        <select
          id="model"
          value={model}
          disabled={!models.length}
          onChange={(event) => {
            setModel(event.target.value);
            setYear('');
          }}
        >
          <option value="">Select a model</option>
          {models.map(({ name }) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="year">First-use year</label>{' '}
        <select id="year" value={year} disabled={!years.length} onChange={(event) => setYear(event.target.value)}>
          <option value="">Select a year</option>
          {years.map(({ year }) => (
            <option key={year}>{year}</option>
          ))}
        </select>
      </div>
      {!makesResult && <p role="status">Loading makes…</p>}
      {make && !makeResult && <p role="status">Loading models…</p>}
      {error && <p role="alert">{error}</p>}
      {entry && <Dimensions entry={entry} />}
      <footer>
        <p>
          Source: Traficom, vehicle register open data (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The data was filtered,
          normalized, and aggregated.
        </p>
      </footer>
    </main>
  );
}
