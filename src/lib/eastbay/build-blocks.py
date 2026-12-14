import json,glob,re,shapefile,gzip,collections
zips=set('94501 94502 94518 94519 94520 94521 94530 94541 94542 94544 94545 94564 94577 94578 94579 94580 94595 94596 94597 94598 94601 94602 94603 94605 94606 94607 94608 94609 94610 94611 94612 94613 94618 94619 94621 94702 94703 94704 94705 94706 94707 94708 94709 94710 94720 94801 94803 94804 94805 94806 94850'.split())
out=collections.defaultdict(set)
for f in glob.glob('tl*.zip'):
 for r in shapefile.Reader(f).iterShapeRecords():
  d=r.record.as_dict()
  if not d['FULLNAME']:continue
  street=re.sub('[^a-z0-9]','',d['FULLNAME'].lower())
  for side in ('L','R'):
   z=d['ZIP'+side]
   if z not in zips:continue
   a,b=d[side+'FROMHN'],d[side+'TOHN']
   if not (a.isdigit() and b.isdigit()):continue
   p=r.shape.points
   coords=[round(y,5) for pt in [p[0],p[-1]] for y in pt]
   out[z+'|'+street].add((int(a),int(b),*coords))
with gzip.GzipFile('blocks.json.gz','wb',mtime=0) as o:o.write(json.dumps({k:sorted(v) for k,v in sorted(out.items())},separators=(',',':')).encode())
