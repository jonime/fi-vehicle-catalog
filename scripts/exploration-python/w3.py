import duckdb
c=duckdb.connect('v.db')
print(c.execute("select tyyppihyv from t where cls='M1' and use_year>=2015 and tyyppihyv is not null limit 6").fetchall())
c.execute("""create or replace table r as select distinct trim(variantti) var, trim(versio) vers, upper(tyyppihyv) ta, len, wid, hei, mass from t where cls='M1' and variantti is not null and versio is not null and tyyppihyv is not null""")
c.execute("""create or replace table vv as select trim(column006) var, trim(column007) vers, upper(trim(column001)||'*'||trim(column002)||'*'||trim(column003)||'*'||trim(column004)) ta, * from ver""")
print(c.execute("select ta from vv limit 3").fetchall())
c.execute("create or replace table j as select r.*, vv.* exclude(var,vers,ta) from r join vv on r.var=vv.var and r.vers=vv.vers and r.ta=vv.ta")
print("matched rows",c.execute("select count(*), count(distinct (var,vers,ta)) from j").fetchall(), "of registry distinct", c.execute("select count(*) from r").fetchall())
jc=[r[0] for r in c.execute("describe j").fetchall()]
for tgt in ['len','wid','hei','mass']:
    best=[]
    for col in jc[7:]:
        n,a=c.execute(f"select count(*) filter(where try_cast(\"{col}\" as double) is not null and {tgt} is not null), count(*) filter(where try_cast(\"{col}\" as double)={tgt}) from j").fetchone()
        if n>500: best.append((round(a/n,3),col,n))
    best.sort(reverse=True); print(tgt,best[:3])
