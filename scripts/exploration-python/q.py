import duckdb,sys
c=duckdb.connect('v.db')
c.execute("""create or replace table v as select * from read_csv('ajo.utf8.csv',delim=';',header=true,all_varchar=true,quote='"',strict_mode=false,null_padding=true)""")
print(c.execute("select count(*) from v").fetchall())
print(c.execute("select count(*) from v where jarnro is null").fetchall())
