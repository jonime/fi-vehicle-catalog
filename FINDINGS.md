# Traficom data feasibility (fi-vehicle-catalog) – measurement results

Measured 2026-12-15. Sources: `Ajoneuvorekisteri.zip` (CSV; file name says snapshot **2026-09-30**, zip updated 2026-10-14, 206 MB → 956 MB CSV) and the OData service `AjoneuvorekisteriVer2` (`/api/v13`). License CC BY 4.0 (attribution required). Large files live in `.cache/exploration/` (git-ignored); analysis scripts are in `scripts/exploration-python/` (DuckDB, Python).

"Passenger car" = classes **M1 + M1G** (off-road M1): 2,752,156 vehicles (5,260,993 rows in the whole register). M1 only: 2,632,274.

## TL;DR

- Dimensions (length, width, height, mass) are present directly, in **mm and kg**. There is **no model year**; the best proxy is the year of `kayttoonottopvm` (date of first use).
- **94.5 %** of passenger cars have all four dimensions; **97.4–100 %** for 2005 and newer. Top-100 models: 97.2 % of vehicles. The gaps are almost entirely old (<2005) cars.
- Make/model data is **fairly messy**: our own normalization and curation layer is needed. The biggest problem is not spelling but that `kaupallinenNimi` is a variant for some makes (BMW `520d xDrive`, Mercedes `C 200 CDI`), not a model.
- Use the **file download** for imports. OData: `$top` max 100, deep `$skip` slows down (6 s/page), full register ≈ 52,600 calls ≈ 1–2 days.
- **Traficom alone is enough** for current and 2005+ cars; for older cars (<2005) the dimensions must be patched from elsewhere or left empty. The WVTA file does not help (fills only ~4 %).

## 1. Fields and units

CSV: ISO-8859-1, `;` separator, 41 columns. Quoted values may contain `;` (e.g. `"DUCATO 14-280MA7-GLOBETROTTER A53(1;2)"`), so a real CSV parser is required. All values are strings; empty = missing. Row count = OData `$count` (5,260,993).

| Need               | Field                                                                                                    | Unit / format | Note                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Make               | `merkkiSelvakielinen`                                                                                    | text          | filled for 100 %                                                                                                  |
| Model (commercial) | `kaupallinenNimi`                                                                                        | text          | missing for 2.3 % of cars (Mercedes 5.3 %, Volvo 3.0 %, BMW 2.3 %)                                                |
| Model designation  | `mallimerkinta`                                                                                          | text          | always filled but includes body/displacement: `XC60 Farmari (AC) 5ov 1969cm3 A`. Not usable as a model name       |
| Variant / version  | `variantti`, `versio`, `tyyppihyvaksyntanro`                                                             | codes         | technical identifiers (e.g. `ZZE121(W)`)                                                                          |
| Length             | `ajonKokPituus`                                                                                          | **mm**        |                                                                                                                   |
| Width              | `ajonLeveys`                                                                                             | **mm**        |                                                                                                                   |
| Height             | `ajonKorkeus`                                                                                            | **mm**        |                                                                                                                   |
| Kerb mass          | `omamassa`                                                                                               | **kg**        | also `teknSuurSallKokmassa`, `tieliikSuurSallKokmassa`                                                            |
| Body type          | `korityyppi`                                                                                             | ISO 3833 code | AA sedan, AB hatchback, AC estate, AD coupe, AE convertible, AF MPV, SA motor caravan, SC ambulance, SD hearse, … |
| Year               | `ensirekisterointipvm` (`dd.mm.yyyy`), `kayttoonottopvm` (`yyyymmdd`; 98.4 % of M1, the rest `yyyy0000`) |               | see below                                                                                                         |

**There is no model year.** Options:

- `ensirekisterointipvm` = first registration in Finland (always filled).
- `kayttoonottopvm` = first use anywhere (year always filled; day missing for 43,000 M1).
- 476,520 (17 %) passenger cars were taken into use before their Finnish registration (used imports; gap typically 1–7 years). The use year describes the car better → **decision: year = year of `kayttoonottopvm`**.
- It is not a true model year: a car registered in December can be next year's model, and facelifts are invisible. A UI may show the year as a range or "registration year".
- Data errors: 1,355 passenger cars with a use year < 1950 (some genuine museum cars, some errors, e.g. a "Mercedes A 180" from 1959).

**Dimension value quality (M1):** median length 4,530 mm, width 1,799, height 1,495, mass 1,446 kg. But outliers exist: length 20…47,714, height 118…15,671,641 (!), mass 116…21,401. Filtering is needed (implausible = length <2000/>7000, width <1200/>2600, height <900/>2600, mass <400/>4000: 7,294 length, 17,966 height, 580 mass values among M1). Examples: height `13972760` (Mercedes E 220 BLUETEC 2019), `14789` (Volvo V60 PHEV), `11510` (Saab 9-5; probably 1151 cm). Visible decimal/unit errors.

## 2. Completeness

Passenger cars (M1+M1G, n = 2,752,156):

| Dimension | Filled                                          |
| --------- | ----------------------------------------------- |
| length    | 98.9 %                                          |
| width     | 99.95 %                                         |
| height    | 94.4 % (**weakest**)                            |
| kerb mass | 99.99 %                                         |
| **all 4** | **94.5 %** (93.8 % with plausibility filtering) |

Other classes (all rows, 5.26 M): all 4 only 70.2 %. N1 (vans) 89.5 %.

**The gap is in old cars** (all 4 dimensions, by use year):

| Year    | Vehicles | All 4  |
| ------- | -------- | ------ |
| 1985–89 | 15,780   | 19.5 % |
| 1990–94 | 26,609   | 19.0 % |
| 1995–99 | 80,364   | 47.6 % |
| 2000–04 | 250,924  | 86.8 % |
| 2005–09 | 472,424  | 97.4 % |
| 2010–14 | 548,896  | 99.7 % |
| 2015–19 | 656,143  | 99.9 % |
| 2020–24 | 533,489  | 99.9 % |
| 2025–   | 129,915  | 100 %  |

Mostly height is missing. 152,106 passenger cars lack ≥1 dimension (151,727 height, 27,828 length); ~49 % of them are 1995–2004, ~48 % pre-1995, only ~3 % (≈5,000) are 2005 or newer.

**Make+model+year combinations** (roughly normalized, see §3; year = use year):

| Metric                                         | Value                                        |
| ---------------------------------------------- | -------------------------------------------- |
| Combinations total (model known)               | 50,592 (2,687,890 vehicles)                  |
| …with ≥1 car having all 4 plausible dimensions | 67.0 % (**98.97 % of vehicles**)             |
| Combinations with ≥10 vehicles                 | 10,750 (cover 97.3 % of vehicles)            |
| …of which all 4 dimensions available           | **97.96 %**                                  |
| Top-100 combinations (model+year)              | 100 % coverage                               |
| Make+model without year                        | 22,716; ≥50 vehicles: 1,571, 98.7 % complete |

The long tail is large: 79 % of combinations have <10 vehicles. The relevant core for a web shop is ≈10,000 combinations (≥10 vehicles).

**Top-30 makes** (passenger cars, 97.0 % of all; "4 dims" plausibility-filtered):

| Make                              | Vehicles | 4 dims  | Note                            |
| --------------------------------- | -------- | ------- | ------------------------------- |
| Toyota                            | 392,833  | 94.1 %  |                                 |
| Volkswagen (two spellings merged) | 288,863  | 93.9 %  | `Volkswagen, VW` + `Volkswagen` |
| Volvo                             | 261,645  | 92.7 %  |                                 |
| Mercedes-Benz                     | 205,846  | 88.2 %  | 3,124 "models" (variants)       |
| Skoda                             | 175,744  | 97.7 %  |                                 |
| Ford                              | 162,561  | 94.5 %  |                                 |
| BMW                               | 142,142  | 95.2 %  | 1,490 "models" (variants)       |
| Nissan                            | 128,493  | 96.8 %  |                                 |
| Audi                              | 125,465  | 94.5 %  |                                 |
| Kia                               | 120,736  | 99.8 %  |                                 |
| Opel                              | 96,304   | 96.5 %  |                                 |
| Peugeot                           | 67,624   | 96.8 %  |                                 |
| Hyundai                           | 60,659   | 99.7 %  |                                 |
| Honda                             | 60,415   | 95.8 %  |                                 |
| Renault                           | 48,562   | 97.9 %  |                                 |
| Citroen                           | 47,007   | 96.4 %  |                                 |
| Mazda                             | 41,504   | 96.9 %  |                                 |
| Tesla                             | 36,475   | 99.96 % |                                 |
| Mitsubishi                        | 35,112   | 97.2 %  |                                 |
| Seat                              | 28,716   | 99.2 %  |                                 |
| Fiat                              | 22,375   | 89.7 %  |                                 |
| Suzuki                            | 20,912   | 95.1 %  |                                 |
| Subaru                            | 18,411   | 94.4 %  |                                 |
| Saab                              | 15,900   | 84.1 %  | old, no new cars                |
| Dacia                             | 14,094   | 99.95 % |                                 |
| Polestar                          | 13,055   | 99.96 % |                                 |
| Chevrolet                         | 11,132   | 75.4 %  |                                 |
| Lexus                             | 10,038   | 97.5 %  |                                 |
| Mini                              | 8,029    | 95.5 %  |                                 |
| Porsche                           | 7,951    | 89.8 %  |                                 |

**Top-100 models** (make + normalized model, all years): 1,658,463 vehicles (60 % of passenger cars), **97.2 %** with all 4 dimensions; 2,115 model+year combinations, **96.5 %** with ≥1 complete car. Weakest: Mercedes Sprinter 24 % (van/motorhome base in M1), Bora 81 %, Mercedes C 180 82 %, **Toyota Corolla 86.6 %** (largest single model, 99,572 vehicles; gaps in old cars), Honda Accord 90 %, Audi A4 91 %, Honda Civic 91 %. All others in the top 100 ≥ 91 %, most >98 %. Largest: Corolla 99,572, Golf 85,687, Octavia 81,528, Avensis 66,202, Yaris 57,761, Focus 55,478, Qashqai 53,022, Passat 49,077, V70 42,812, Auris 36,663.

**Variance within one model year (important!):** among combinations with ≥10 cars, dimensions vary by variant: length median range 23 mm (p90: 270 mm), height 30 mm (p90: 110 mm), mass 137 kg (p90: 372 kg), width 0 mm (p90: 54 mm). Cause: different bodies/trims under one name (Golf / Golf Variant, wheels, roof rails, engines). Recommendation: publish **median + min–max** and document the inaccuracy. For a web shop, ±1–10 cm in length/height may be acceptable; decide per use case.

### Published groups without measured height (spec 017)

Snapshot 2026-09-30, `MIN_YEAR=1950`, `MIN_VEHICLES=10`. Counts include all published vehicles in a group when no vehicle in that group contributed a plausible height.

| First-use year | Published groups | Groups missing height | Published vehicles | Vehicles in groups missing height |
| -------------- | ---------------- | --------------------- | ------------------ | --------------------------------- |
| Before 1990    | 464              | 18                    | 14,118             | 281                               |
| 1990–1999      | 844              | 78                    | 73,920             | 2,504                             |
| 2000–2004      | 1,089            | 5                     | 231,386            | 166                               |
| 2005 and later | 7,507            | 2                     | 2,294,115          | 48                                |
| All years      | 9,904            | 103                   | 2,613,539          | 2,999                             |

The catalog leaves height absent for these groups and keeps `complete` false. The gaps affect 0.11% of published vehicles. Measured height and measured completeness remain the public fields.

## 3. Messiness of make and model names

### Makes (passenger cars): 1,107 raw values → ~843 normalized

- **Case:** `Toyota` 392,831 / `TOYOTA` 2; `Polestar`/`POLESTAR`; `Knaus` 318/`KNAUS` 7; `Pössl` 296/`PÖSSL` 11/`Poessl` 399/`POESSL` 1.
- **Biggest problem, same make under different names:** `Volkswagen, VW` (160,195) vs `Volkswagen` (128,666) vs `VOLKSWAGEN-VW` (1). Without merging, VW would show as two makes and Golf, Passat etc. would be duplicated. Likewise `Tesla` (36,475) vs `Tesla Motors` (1,597).
- **Hyphen / space:** `Land Rover` 6,747 / `LAND-ROVER` 2; `Mercedes-Benz` / `MERCEDES-BENZ-`; `Fiat-Kabe` / `FIAT KABE` / `FIAT/KABE`.
- **Motorhomes:** make is often base + builder (`Fiat-Dethleffs`, `Ford-Hymer`, `Fiat-Adria`), many spellings. Not wanted in a web shop; excluded (see §6).
- **Long tail:** 819 makes with <10 vehicles. E.g. `Theault`, `De Dion-Bouton`, `FORD MUSTANG` (model in make field).
- Accents: `Pössl` vs `Poessl`; `strip_accents` + uppercase + alias map suffices. Of the top-30 makes only VW (and Tesla Motors) need a manual alias.

### Models (`kaupallinenNimi`)

Raw counts are large: Mercedes 3,677 distinct values, BMW 2,187, Volvo 1,166, Ford 1,368, Toyota 1,016. Causes:

1. **Make name inside the model:** Toyota Corolla: `COROLLA` 58,287, **`TOYOTA COROLLA` 41,155**, `Corolla` 110, `corolla` 3, `Toyota Corolla` 15. The prefix `<MAKE> ` appears on 289,212 vehicles (10 %).
2. **Upper/lower case:** `OCTAVIA` 80,371 vs `Octavia` 1,156; `FOCUS` 34,821 vs `Focus` 20,655; `V60 PLUG IN HYBRID`/`V60 Plug in Hybrid`.
3. **Old rows are free text from registration documents:** `2D COROLLA 1200-KE20/2340`, `4D OCTAVIA RS COMBI 2.0TDI DPF-125-H-1Z/258`, `COROLLA Sedan (AA) 4ov 1598cm3`. A prefix `\d[A-Z]? ` (e.g. `4D `) occurs on 4,704 rows.
4. **Variant/engine in the name (BMW, Mercedes, Volvo):** BMW `520d`, `520d xDrive`, `X3 xDrive30e`; Mercedes `C 200 CDI`, `E 220 d 4MATIC`, `GLC 300 e 4MATIC`; Volvo `XC60 T8 Twin Engine`. A clean model (BMW 5 Series, Mercedes C-Class) needs **hand-maintained family rules**. This is the single largest cost.
5. **Sub-models/bodies as own rows:** `Golf`, `Golf Plus`, `Golf Sportsvan`, `Octavia Combi`, `Focus C-Max`, `Astra Sports Tourer`, `Yaris Hybrid`/`Yaris Cross`. Users often expect one "Golf" choice.
6. **Missing model:** 64,243 passenger cars (2.3 %): Mercedes 10,917, Volvo 7,954, VW 6,358, Toyota 4,274, Ford 3,921, BMW 3,205.
7. **Only `mallimerkinta` available:** it includes body info, so it is **not** a model name.
8. Rough `upper + strip_accents + prefix removal` reduced model counts: Toyota 1,016→779, VW 1,115→894, BMW 2,187→1,290, Mercedes 3,677→2,488. Still >99 % of volume sits in ~10,000 combinations (≥10 vehicles), so **a curated top-N allowlist + automatic cleanup** is the most cost-effective approach.

**Normalization need:** (a) automatic: uppercase/accent/punctuation, VW alias, make prefix and `\d[A-Z] ` prefix removal → covers top-100 models almost fully; (b) semi-automatic: BMW/Mercedes/Volvo family maps (5–10 makes, hundreds of names); (c) long tail (<10 vehicles/combination, motorhomes, museum cars) dropped by threshold.

### Mercedes-Benz commercial-name recovery (spec 016)

The 2026-09-30 snapshot contains 201,516 Mercedes-Benz records after the catalog's M1/M1G, body-type and first-use-year filters (`MIN_YEAR=1950`). Of those, 10,814 have a blank `kaupallinenNimi` and 190,702 have a known name. We inventoried exact `mallimerkinta`, `variantti` and `versio` values. Variant and version codes are frequently blank or differ within a single designation. For example, 131 of 137 rows with the C 220 D designation below have both codes blank. `Farmari (AC) 5ov 2143cm3 A` gives only body and engine displacement and cannot identify the model.

The review used a seeded 50/50 split of rows with known names and compared catalog-normalized keys. An exact designation qualified when it had at least ten blank-name rows, at least ten known rows in each partition, and a single identical variant key across both partitions. The split used seed 423139 over the sorted `(kaupallinenNimi, mallimerkinta, variantti, versio)` inventory. All rows matching these 14 designations in the held-out partition agreed with the proposed variant, including CDI and drivetrain where applicable.

| Exact designation                            | Catalog variant key | Discovery matches | Held-out matches | Blank names recovered |
| -------------------------------------------- | ------------------- | ----------------- | ---------------- | --------------------- |
| `4D SEDAN C 220D-202121/269`                 | C 220 D             | 38                | 37               | 62                    |
| `4D SEDAN E 200-210035/283`                  | E 200               | 13                | 20               | 45                    |
| `4D SEDAN E 220 DIESEL-210004/283`           | E 220 D             | 22                | 24               | 34                    |
| `4D C 180 SEDAN-203035/272`                  | C 180               | 84                | 78               | 19                    |
| `4D C 200 CDI SEDAN-203007/272`              | C 200 CDI           | 89                | 91               | 18                    |
| `4D E 220 CDI SEDAN-211006/285`              | E 220 CDI           | 25                | 29               | 18                    |
| `5D 270CDI KOMBI AUTOMATIC-5-163113-4X4/282` | ML 270 CDI          | 28                | 25               | 18                    |
| `4D C 200 CDI SEDAN AUTOMATIC-203007/272`    | C 200 CDI           | 282               | 277              | 16                    |
| `4D SEDAN 190-201023/2670`                   | 190                 | 46                | 61               | 16                    |
| `4D SEDAN C 200 CDI-202134/269`              | C 200 CDI           | 24                | 19               | 14                    |
| `4D C 180 SEDAN AUTOMATIC-203035/272`        | C 180               | 45                | 42               | 13                    |
| `4D E 240 SEDAN AUTOMATIC-211061/285`        | E 240               | 48                | 54               | 13                    |
| `4D E 320 SEDAN AUTOMATIC-211065/285`        | E 320               | 22                | 33               | 10                    |
| `CLK 320 COUPE AUTOMATIC-209365/272`         | CLK 320             | 15                | 14               | 10                    |

Ambiguous designations remain unresolved. `4D SEDAN 190D-201122/2670` was recorded as both `190D` and `190`, and `ROADSTER SLK 230 KOMPRESSOR-170447/240` was recorded as `SLK 200`, `SLK 230` and `SLK 230 Kompressor`. The common `4D SEDAN C 180-202018/269` designation also had multiple canonical keys in both partitions.

With `MIN_VEHICLES=10`, published Mercedes-Benz vehicles increased from 180,510 to 180,842. Of the 306 recovered rows, 233 joined existing published groups, 61 joined six newly published groups, and 12 remained below threshold. The six new groups contain 99 vehicles in total, including 38 previously filtered records with known names. Existing make/model/year names and vehicle counts were preserved or augmented. Other makes had identical entries.

### Model-name audit outside the 30 largest makes (spec 044)

The audit used the **2026-09-30** Traficom snapshot at source commit `6d73c9b259709ee8e477a84e8670b8e88d658290`, with `MIN_YEAR=1950` and `MIN_VEHICLES=10`. The SHA-256 of `.cache/Ajoneuvorekisteri.zip` was `fc1183f57e267da9381f293b1537d096d7673b7a438bff416940fc07418c10aa`.

We ranked the published makes in `npm run --silent report -- --json --top=0` by descending `perMake[].catalogVehicles`, breaking ties by Finnish make name. Land Rover was 30th with 7,045 vehicles. We used `parseWorklist` from `src/report.ts` to select rows in `dist/unmapped.csv` from the remaining makes with `catalogVehicles > 0`. We reviewed them in descending published count and counted each canonical make and rewritten `key` once. The `allCaps` styling clue was true for 110 rows. We compared the current labels with the same make's catalog entries, including mapped names, and checked the override, rewrite and family tables. For flagged cases, we checked the relevant aggregate commercial names, body codes and type approvals in the same register. Those supporting register observations can include years below the publication threshold. The impact figures use only published vehicles.

The 34 included makes had 40,436 published vehicles. The reviewed keys cover 40,017, matching the sum of `unmappedCatalogVehicles` for those makes and reconciling for each make below. The other 419 vehicles had name overrides (`MiTo`, `Han` and `Tivoli`). The published catalog and the three mapping tables are unchanged.

| Outcome                  | Keys | Published vehicles |
| ------------------------ | ---: | -----------------: |
| Keep                     |  140 |             38,291 |
| Spelling correction      |    4 |              1,051 |
| Possible grouping change |    9 |                527 |
| Unresolved               |    3 |                148 |
| Total                    |  156 |             40,017 |

| Make        | Reviewed keys | Published vehicles on reviewed keys | All published vehicles | Kept labels                                                                                                              |
| ----------- | ------------: | ----------------------------------: | ---------------------: | ------------------------------------------------------------------------------------------------------------------------ |
| Porsche     |             9 |                               6,887 |                  6,887 | `Cayenne`, `Taycan`, `911`, `Macan`, `Panamera`, `Boxster`, `Cayman`, `718`                                              |
| Chrysler    |            10 |                               4,513 |                  4,513 | `Sebring`, `300C`, `Grand Voyager`, `Voyager`, `Neon`, `PT Cruiser`, `Crossfire`, `300M`, `300`, `Stratus`               |
| Cupra       |             7 |                               4,152 |                  4,152 | `Born`, `Formentor`, `Leon ST`, `Tavascan`, `Terramar`, `Raval`, `Leon`                                                  |
| Jaguar      |            11 |                               3,696 |                  3,696 | `XF`, `I-PACE`, `X-Type`, `S-Type`, `XE`, `F-PACE`, `XJ`, `XF Sportbrake`, `E-PACE`, `XK`, `F-TYPE`                      |
| Jeep        |             9 |                               3,624 |                  3,624 | `Grand Cherokee`, `Compass`, `Cherokee`, `Renegade`, `Patriot`, `Wrangler Unlimited`, `Avenger`, `Wrangler`, `Commander` |
| MG          |            10 |                               3,082 |                  3,082 | `MG4`, `Marvel R`, `MG5`, `ZS`, `MG3`, `S5`, `HS`, `S6`                                                                  |
| Alfa Romeo  |            12 |                               2,590 |                  2,863 | `Giulietta`, `Giulia`, `159`, `159 Sportwagon`, `156`, `147`, `Stelvio`, `Tonale`, `Junior`, `GT`, `Brera`, `Spider`     |
| BYD         |            10 |                               2,740 |                  2,808 | `Atto 3`, `Seal`, `Sealion 7`, `Seal U`, `Dolphin Surf`, `Tang`, `Dolphin`, `Seal 6 Touring`, `Atto 2`, `Seal 6`         |
| Smart       |             8 |                               2,450 |                  2,450 | `#5`, `#3`, `#1`, `Roadster`                                                                                             |
| Dodge       |             7 |                               1,715 |                  1,715 | `Caliber`, `Avenger`, `Journey`, `Nitro`, `Challenger`, `Aspen`, `Charger`                                               |
| Lada        |            10 |                               1,317 |                  1,317 | `1200`, `4X4`, `Samara`, `1500`, `112`, `2107`, `1119`, `111`, `1117`, `2104`                                            |
| Daewoo      |             6 |                                 668 |                    668 | `Kalos`, `Nubira`, `Matiz`, `Evanda`, `Lacetti`, `Tacuma`                                                                |
| DS          |             6 |                                 510 |                    510 | `DS3 Crossback`, `3`, `9`                                                                                                |
| Xpeng       |             3 |                                 349 |                    349 | `G6`, `G9`, `P7+`                                                                                                        |
| Maxus       |             2 |                                 316 |                    316 | `Euniq 6`, `Euniq 5`                                                                                                     |
| Ssangyong   |             2 |                                 237 |                    315 | `Korando`, `Rexton`                                                                                                      |
| Datsun      |             3 |                                 174 |                    174 | –                                                                                                                        |
| Aion        |             2 |                                 157 |                    157 | `V`, `UT`                                                                                                                |
| Cadillac    |             8 |                                 152 |                    152 | `CTS`, `BLS`, `SRX`, `Eldorado`, `Escalade`                                                                              |
| Rover       |             3 |                                 141 |                    141 | `75`, `400 Series`, `200 Series`                                                                                         |
| Pontiac     |             2 |                                 114 |                    114 | `Firebird`, `Bonneville`                                                                                                 |
| KG Mobility |             1 |                                  84 |                     84 | `Torres`                                                                                                                 |
| Lancia      |             2 |                                  74 |                     74 | `Voyager`, `Delta`                                                                                                       |
| Niva        |             1 |                                  65 |                     65 | `1600`                                                                                                                   |
| Bentley     |             2 |                                  35 |                     35 | `Bentayga`, `Flying Spur`                                                                                                |
| Lynk&Co     |             1 |                                  35 |                     35 | `01`                                                                                                                     |
| Daihatsu    |             1 |                                  28 |                     28 | `Feroza`                                                                                                                 |
| Talbot      |             1 |                                  26 |                     26 | `Horizon`                                                                                                                |
| Lincoln     |             2 |                                  20 |                     20 | `Continental`, `Continental Mark V`                                                                                      |
| Lamborghini |             1 |                                  16 |                     16 | `Urus`                                                                                                                   |
| Seres       |             1 |                                  16 |                     16 | `5`                                                                                                                      |
| Maserati    |             1 |                                  14 |                     14 | `Quattroporte`                                                                                                           |
| FAW         |             1 |                                  10 |                     10 | `E-HS9`                                                                                                                  |
| Ferrari     |             1 |                                  10 |                     10 | `California`                                                                                                             |

The retained labels are listed in descending published count within each make. In this snapshot each reviewed key had a distinct label within its make. For example, `159 Sportwagon` and `159` remain distinct body choices, and `Wrangler Unlimited` stays separate from `Wrangler`. The Cupra rules strip powertrain suffixes and route Sportstourer spellings to `Leon ST`, a separate choice from `Leon`. The Seat override for `León` is scoped to Seat.

#### Confirmed spelling corrections

The four candidates have no exact-name collision with a published label or an existing override for the same make. The audited makes have no entries in `model-families.csv`, which covers BMW and Mercedes-Benz. For a follow-up, use a display override for each exact key, add regression tests, then compare the year groups, measurements and vehicle counts on the same snapshot. Under the [release rules](RELEASING.md#automated-releases), changing any of these published labels is a deliberate rename and requires `!` in the PR title, for example `data!: correct Smart model spellings`.

| Make     | Key              | Current label    | Proposed label   | Published vehicles | Evidence and distinct choices                                                                                                                                                                                                                                                                         |
| -------- | ---------------- | ---------------- | ---------------- | -----------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Smart    | `FORTWO COUPE`   | `Fortwo Coupe`   | `fortwo coupé`   |                517 | The register has lowercase `fortwo coupe`. The proposed label keeps the `fortwo` styling and uses `coupé` to match the spelling of this body style elsewhere in the catalog. The MHD and CDI rules already resolve to this key. Keep the two-seat coupé distinct from `Fortwo Cabrio` and `Roadster`. |
| Smart    | `FORFOUR`        | `Forfour`        | `forfour`        |                444 | Lowercase `forfour` is present in the register and agrees with `EQ forfour`. The engine suffix rules already resolve to this key. Preserve `EQ forfour` as a separate choice pending the grouping review below.                                                                                       |
| Smart    | `FORTWO CABRIO`  | `Fortwo Cabrio`  | `fortwo cabrio`  |                 75 | Lowercase `fortwo cabrio` is present in the register. Keep the cabrio body separate from the coupé and Roadster.                                                                                                                                                                                      |
| Cadillac | `COUPE DE VILLE` | `Coupe De Ville` | `Coupe de Ville` |                 15 | The register uses both forms. The proposal keeps the plain `Coupe` spelling and lowercases the particle in `de Ville`. Keep the Coupe de Ville distinct from the Eldorado and any Sedan de Ville records.                                                                                             |

#### Possible grouping changes for owner review

The vehicle counts are the published counts of the reviewed keys in each row. Each candidate name that already exists is called out so a follow-up can check model-year collisions. Published counts for comparison labels classified as keep are excluded from the follow-up totals. No existing family maps refer to these keys. Any merge that removes a published choice also requires a breaking-change title. An optional family could preserve the individual choices, subject to owner approval and a check of the pooled measurements.

| Make and reviewed keys          | Current labels and published vehicles    | Proposed target to investigate                                 | Evidence, uncertainty and next step                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------- | ---------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DS `7 CROSSBACK`, `DS7`         | `7 Crossback` (229), `DS7` (33)          | `7`, or a `7` family preserving both labels                    | Both use body code AC and revisions of the same base type approval `e2*2007/46*0601`. Published years split at 2022/2023, consistent with a name change at a facelift. Compare the facelift measurements and choose the label policy before combining anything. `DS3 Crossback` uses a different approval and stays separate.                                                                                                                                                             |
| Datsun `100A`, `120A`, `CHERRY` | `100A` (113), `120A` (45), `Cherry` (16) | `Cherry` family, retaining all three entries                   | A Cherry family is plausible. The published year ranges are 1975–1978, 1979–1980 and 1982, respectively. Body codes vary and most register rows have no code for these designations. Verify the generations and body styles from period documentation before proposing a family. `Cherry` is already a model and would need an explicit self-mapping.                                                                                                                                     |
| MG `EHS`, `RX6`                 | `EHS` (55), `RX6` (15)                   | `EHS` for RX6 first, with an `HS` family considered separately | All 15 RX6 register rows say `RX6 Plug-in Hybrid` or include the make prefix, have body code AB and use the same base approval `e5*2018/858*00003` seen for EHS. The existing rules strip `Plug-in Hybrid` from both names. Verify variant/version codes and dimensions before merging the two, since both publish a 2021 entry. The later `HS` (84 vehicles in 2024–2026) has a different base approval and should stay distinct unless the owner approves a family. Keep `ZS` separate. |
| Cadillac `K10706-ESCALADE`      | `K10706-Escalade` (11)                   | `Escalade`                                                     | Both labels publish in 2007 and share revisions of approval `e13*2001/116*0191`. The prefix looks like a designation code. Compare wheelbase, dimensions and variant codes to rule out a distinct length or body before rewriting it to the existing `Escalade` (13). Preserve any long-wheelbase choice if the evidence supports one.                                                                                                                                                    |
| Smart `EQ FORFOUR`              | `EQ forfour` (10)                        | `forfour`                                                      | The 2019 EQ and newer combustion `Forfour` register entries share revisions of base approval `e1*2001/116*0413`. Published `Forfour` years also include the earlier generation. Compare the separate generations and body dimensions before treating EQ as a powertrain suffix. Keep both `fortwo` bodies separate.                                                                                                                                                                       |

#### Unresolved labels

| Make and key           | Current label and published vehicles | Evidence, possible collision and next step                                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DS `DS4`               | `DS4` (125)                          | The same key publishes in 2016 and 2022–2023. Register records span body codes AB and AC. Review the generations and the make-prefix convention before choosing `DS 4` or `4`. Neither is currently published under DS. Keep `3`, `DS3 Crossback`, and Citroën's separately published `DS4` distinct.                                                                             |
| Porsche `987`          | `987` (12)                           | The raw designation occurs with both AD (coupé) and AE (convertible) and shares a base approval with both `Cayman` and `Boxster`. `Cayman` already publishes in 2008, the sole published year for `987`. Resolve the designations per body and year and rerun the threshold comparison before proposing either target. Keep the Boxster and Cayman bodies distinct.               |
| Cadillac `SEVILLE STS` | `Seville STS` (11)                   | The only published year is 2005 and the aggregate register entries use multiple base approvals. Check model designations and the transition from Seville to STS before considering `STS`. That name does not currently collide with a published Cadillac choice. Keep the older Seville and any separately identifiable STS generation distinct if the cross-check confirms both. |

## 4. OData vs. file download

Tried 2026-12-15.

|             | File (zip/CSV)                                     | OData `AjoneuvorekisteriVer2`                                                                                   |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Size        | 206 MB zip → 956 MB, download a few minutes        | 5,260,993 rows, no bulk download                                                                                |
| Page size   | –                                                  | **`$top` max 100** (`$top=1000` → HTTP 400)                                                                     |
| Speed       | –                                                  | 0.1 s without skip; **skip adds latency**: `$skip=100,000` 0.23 s, 1 M ≈ 1.5 s, 2 M ≈ 3 s, 3 M ≈ 6 s            |
| Full import | a few minutes + parsing                            | 52,610 calls × ~3 s ≈ **~44 h** single-threaded (no rate-limit errors in a 30-call test, no API key)            |
| Filtering   | none                                               | `$filter`/`$select`/`$orderby` work: `$filter=ajoneuvoluokka eq 'M1' and merkkiSelvakielinen eq 'Volvo'` 0.12 s |
| Schema      | same column names (`NEDC_Co2` vs OData `NEDC_CO2`) | same + `ID`                                                                                                     |
| Freshness   | snapshot 2026-09-30, zip updated 2026-10-14        | live                                                                                                            |

**Recommendation: import from the file download** (zip → CSV, ISO-8859-1 → UTF-8, quote-aware parser, periodic build). OData is only useful for spot checks. Do not hard-code the file name: Traficom may rename the CSV inside the zip.

## 5. WVTA file (type approvals, `wvta.zip`)

- 1.47 GB zip → **~47 GB** unpacked (DB2 `.del` dump: `VERSIO` 10.5 M rows, `PAASTO` 50 M, …). **No header row, no field descriptions**; columns were identified empirically and matched the register only 50–80 %.
- Join key: `tyyppihyvaksyntanro` + `variantti` + `versio`; matched 107,911 unique keys (47 % of the register's 229,825 passenger-car keys).
- **Little benefit for patching:** of the 152,106 cars missing a dimension only **6,172 (4 %)** would get all dimensions from WVTA; older (<2005) cars have no type-approval row. Not worth it.

## Recommendation

1. **Traficom alone suffices** for 2005+ passenger cars (97–100 % complete) and the top-100 models (97 %), which is the vast majority of web-shop customers (≈2.34 M of 2.75 M passenger cars were taken into use 2005 or later).
2. **Old cars (<2005; ~147,000 passenger cars missing ≥1 dimension) and the long tail** need patching: an external source (Wikidata, a purchased database, manufacturer data), a hand-curated top-N table, or leave empty and flag `partial`. Prioritize Toyota Corolla/Carina/Avensis, VW Golf/Passat/Bora, Volvo 850/V70/S60.
3. **Pipeline:** CSV import → plausibility filter → normalization (make aliases + model cleanup + family map) → aggregation (make+model+year, median + min–max + n) → publish precomputed JSON (≈10,000 combinations, `≥10 vehicles` threshold, small package).

## Open risks

- Figures are a **snapshot** (2026-09-30) of vehicles in traffic, not a historical model catalog: models that left traffic disappear.
- Model year is a proxy; variants within a year can differ by more than 10 cm.
- Exploration scripts use rough normalization (`scripts/exploration-python/a5.py`); the real pipeline (`src/`) gives different combination counts.

## 6. Decisions (2026-12-15)

1. Year = year of `kayttoonottopvm` (many cars are imported).
2. BMW and Mercedes-Benz are presented per variant (no series/class grouping, because variants differ in weight).
3. Normalization is done with mapping tables (see `data/`).
4. Motorhomes (`korityyppi` SA, plus motorhome makes in `data/excluded-makes.csv`), ambulances (SC) and hearses (SD) are excluded.

**All-caps names are not only a tail problem:** 65 % of passenger-car `kaupallinenNimi` values are entirely upper-case (1.75 M / 2.69 M). By make: Toyota 99 %, Škoda 99 %, VW 99 %, Honda 95 %, Opel 94 %, Kia 78 %, Ford 59 %, Mercedes 54 %, Volvo 30 %, Audi 25 %, BMW 2 %, Peugeot 3 %. The same model often appears in both forms (3,353 of 22,716 make+model keys have ≥2 spellings), so case conversion cannot be blind (`T-ROC`, `C-HR`, `GTI`, `RAV4`, `CX-5`, `ID.3` vs `Corolla`, `Octavia`).

See [AGENTS.md](AGENTS.md#conventions) for the mapping-table design and [CONTRIBUTING.md](CONTRIBUTING.md#curate-make-and-model-names) for the curation workflow.
