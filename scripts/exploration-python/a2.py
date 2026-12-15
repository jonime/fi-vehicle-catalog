import duckdb
c=duckdb.connect('v.db')
def q(s,n=60):
    r=c.execute(s); print([d[0] for d in r.description])
    for x in r.fetchmany(n): print(x)
    print()
for cls in ["ALL","M1","M1G","N1"]:
    w="where true" if cls=="ALL" else f"where cls='{cls}'"
    print("##",cls)
    q(f"""select count(*) n,
     round(100*avg((len is not null)::int),2) len, round(100*avg((wid is not null)::int),2) wid,
     round(100*avg((hei is not null)::int),2) hei, round(100*avg((mass is not null)::int),2) mass,
     round(100*avg((len is not null and wid is not null and hei is not null and mass is not null)::int),2) all4,
     round(100*avg((len is not null and wid is not null and hei is not null)::int),2) dims3,
     round(100*avg((make is not null)::int),2) make, round(100*avg((comname is not null)::int),2) comname,
     round(100*avg((modelmark is not null)::int),2) modelmark,
     round(100*avg((use_year>0)::int),2) useyr from t {w}""")
print("## M1 ranges")
q("""select 'len' f,min(len),quantile_cont(len,[.001,.01,.5,.99,.999]),max(len) from t where cls='M1'
 union all select 'wid',min(wid),quantile_cont(wid,[.001,.01,.5,.99,.999]),max(wid) from t where cls='M1'
 union all select 'hei',min(hei),quantile_cont(hei,[.001,.01,.5,.99,.999]),max(hei) from t where cls='M1'
 union all select 'mass',min(mass),quantile_cont(mass,[.001,.01,.5,.99,.999]),max(mass) from t where cls='M1'""")
print("## year diff M1 (use_year vs reg_year)")
q("select count(*) filter(where use_year=0 or use_year is null) no_use, count(*) filter(where use_year<reg_year) use_before, count(*) filter(where use_year>reg_year) use_after, count(*) filter(where use_year=reg_year) same from t where cls='M1'")
q("select reg_year-use_year d,count(*) from t where cls='M1' and use_year>0 group by 1 order by 2 desc limit 8")
print("## implausible M1")
q("select count(*) filter(where len<2000 or len>7000) len_bad, count(*) filter(where wid<1200 or wid>2600) wid_bad, count(*) filter(where hei<900 or hei>2600) hei_bad, count(*) filter(where mass<400 or mass>4000) mass_bad from t where cls='M1'")
q("select make,comname,reg_year,len,wid,hei,mass from t where cls='M1' and hei>5000 limit 5")
