import duckdb
c=duckdb.connect('v.db')
c.execute("""create or replace table vw as select var,vers,ta, any_value(try_cast(column025 as int)) filter(where try_cast(column025 as int)>0) w_hei, any_value(try_cast(column030 as int)) filter(where try_cast(column030 as int)>0) w_len,
 any_value(try_cast(column027 as int)) filter(where try_cast(column027 as int)>0) w_wid, any_value(try_cast(column029 as int)) filter(where try_cast(column029 as int)>0) w_mass
 from (select trim(column006) var, trim(column007) vers, upper(trim(column001)||'*'||trim(column002)||'*'||trim(column003)||'*'||trim(column004)) ta, * from ver) group by 1,2,3""")
c.execute("""create or replace table m1 as select *, trim(variantti) var, trim(versio) vers, upper(tyyppihyv) ta from t where cls in ('M1','M1G')""")
print(c.execute("""select count(*) n_missing_any, count(*) filter(where w.var is not null) matched,
 count(*) filter(where m.hei is null and w.w_hei is not null) hei_fillable, count(*) filter(where m.hei is null) hei_missing,
 count(*) filter(where m.len is null and w.w_len is not null) len_fillable, count(*) filter(where m.len is null) len_missing,
 count(*) filter(where (m.len is null or m.wid is null or m.hei is null or m.mass is null) and
   (m.len is not null or w.w_len is not null) and (m.wid is not null or w.w_wid is not null) and (m.hei is not null or w.w_hei is not null) and (m.mass is not null or w.w_mass is not null)) complete_after
 from m1 m left join vw w on m.var=w.var and m.vers=w.vers and m.ta=w.ta
 where m.len is null or m.wid is null or m.hei is null or m.mass is null""").fetchall())
print(c.execute("select count(*) from m1 where len is null or wid is null or hei is null or mass is null").fetchall())
print(c.execute("select use_year//5*5 y, count(*) n, count(*) filter(where variantti is not null and versio is not null and tyyppihyv is not null) has_keys from m1 where len is null or wid is null or hei is null or mass is null group by 1 order by 1 desc limit 12").fetchall())
# agreement for hei on a sample
print(c.execute("select count(*) filter(where abs(m.hei-w.w_hei)<=20), count(*) from m1 m join vw w on m.var=w.var and m.vers=w.vers and m.ta=w.ta where m.hei is not null and w.w_hei is not null").fetchall())
