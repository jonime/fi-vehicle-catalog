import duckdb
c=duckdb.connect('v.db')
c.execute("""create or replace table t as select
 ajoneuvoluokka cls, try_cast(substr(ensirekisterointipvm,7,4) as int) reg_year,
 try_cast(substr(kayttoonottopvm,1,4) as int) use_year, ensirekisterointipvm regdate,
 nullif(trim(merkkiSelvakielinen),'') make, nullif(trim(kaupallinenNimi),'') comname, nullif(trim(mallimerkinta),'') modelmark,
 nullif(trim(variantti),'') variantti, nullif(trim(versio),'') versio, nullif(trim(tyyppihyvaksyntanro),'') tyyppihyv,
 nullif(try_cast(ajonKokPituus as int),0) len, nullif(try_cast(ajonLeveys as int),0) wid,
 nullif(try_cast(ajonKorkeus as int),0) hei, nullif(try_cast(omamassa as int),0) mass,
 try_cast(teknSuurSallKokmassa as int) gvm, ajoneuvonkaytto, kayttovoima, korityyppi, jarnro
 from v""")
