import duckdb
c=duckdb.connect('v.db')
def q(s,n=60):
    r=c.execute(s); print([d[0] for d in r.description])
    for x in r.fetchmany(n): print(x)
    print()
c.execute("""create or replace table p as select *,
 case when upper(make) in ('VOLKSWAGEN, VW','VOLKSWAGEN-VW') then 'VOLKSWAGEN' else upper(strip_accents(make)) end mk,
 (len is not null and wid is not null and hei is not null and mass is not null
   and len between 2000 and 7000 and wid between 1200 and 2600 and hei between 900 and 2600 and mass between 400 and 4000) ok4,
 (len is not null and wid is not null and hei is not null and mass is not null) has4
 from t where cls in ('M1','M1G')""")
c.execute("""create or replace table p2 as select *,
 trim(regexp_replace(regexp_replace(upper(strip_accents(coalesce(comname,''))),'^(\\d[A-Z]? )','') , '^'||regexp_replace(mk,'([^A-Z0-9 ])','\\\\\\1','g')||' ','')) md from p""")
print("## vehicle-level M1+M1G")
q("select count(*) n, round(100*avg(has4::int),2) has4, round(100*avg(ok4::int),2) plausible4, round(100*avg((md<>'')::int),2) has_model from p2")
print("## combos make+model+use_year")
q("""with g as (select mk,md,use_year,count(*) n,count(*) filter(where has4) n4, count(*) filter(where ok4) nok,
   max(len)-min(len) lrange from p2 where md<>'' group by all)
 select count(*) combos, sum(n) veh,
  round(100*avg((n4>0)::int),2) combo_any4, round(100*avg((n4=n)::int),2) combo_all4,
  round(100*avg((nok>0)::int),2) combo_anyok, round(100*avg((n>=10)::int),1) pct_combos_ge10,
  round(100*sum(n) filter(where nok>0)/sum(n),2) veh_in_combo_with_ok,
  count(*) filter(where n>=10) combos_ge10, round(100*avg((n4>0)::int) filter(where n>=10),2) any4_ge10, round(100*avg((nok>0)::int) filter(where n>=10),2) anyok_ge10 from g""")
print("## combos make+model (no year)")
q("""with g as (select mk,md,count(*) n,count(*) filter(where ok4) nok from p2 where md<>'' group by all)
 select count(*) combos, round(100*avg((nok>0)::int),2) anyok, count(*) filter(where n>=50) ge50 , round(100*avg((nok>0)::int) filter(where n>=50),2) anyok_ge50 from g""")
print("## spread in combos with >=10 veh & ok (len/hei/mass range, p50 p90)")
q("""with g as (select mk,md,use_year,count(*) n, max(len)-min(len) lr, max(hei)-min(hei) hr, max(wid)-min(wid) wr, max(mass)-min(mass) mr
  from p2 where md<>'' and ok4 group by all having count(*)>=10)
 select count(*), quantile_cont(lr,[.5,.9]) len_range, quantile_cont(wr,[.5,.9]) wid_range, quantile_cont(hr,[.5,.9]) hei_range, quantile_cont(mr,[.5,.9]) mass_range from g""")
print("## top 30 makes")
q("""select mk, count(*) n, round(100*avg(has4::int),2) has4, round(100*avg(ok4::int),2) ok4, round(100*avg((md<>'')::int),2) has_model,
  count(distinct md) models, count(distinct (md,use_year)) model_years,
  min(use_year) filter(where use_year>1900) y0, max(use_year) y1 from p2 group by 1 order by 2 desc limit 30""",30)
