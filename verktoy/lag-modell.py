# Gjør tinyasr mindre tilbøyelig til å hoppe over ord: trekker 2,0 fra modellens «skriv ingenting»-verdi.
# Bruk: python3 lag-modell.py nl-sv-no-da-is-af.tzf.gz ../public/m/norsk2 2
import gzip,struct,sys
src,ut,straff=sys.argv[1],sys.argv[2],float(sys.argv[3])
b=bytearray(gzip.open(src).read());n=b'joiner.output_linear.bias'
assert b.count(n)==1
i=b.find(n)+len(n);typ,nd=b[i],b[i+1];antall=struct.unpack_from('<I',b,i+2)[0];i+=2+4*nd;i+=-i%4
assert (typ,nd,antall)==(0,1,3616)
v=struct.unpack_from('<f',b,i)[0];assert 3.9<v<4.0,v
struct.pack_into('<f',b,i,v-straff);print('tom-verdi',v,'->',v-straff)
z=gzip.compress(bytes(b),9,mtime=0);open(ut+'-1.bin','wb').write(z[:20000000]);open(ut+'-2.bin','wb').write(z[20000000:]);print(len(z))
