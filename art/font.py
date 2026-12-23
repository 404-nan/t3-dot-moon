# Doto (OFL) から、数字だけの小さい書体を作る
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
import base64
f=TTFont('doto.ttf'); print({a.axisTag:(a.minValue,a.defaultValue,a.maxValue) for a in f['fvar'].axes})
for w in (700,900):
    g=instantiateVariableFont(TTFont('doto.ttf'),{'ROND':100,'wght':w}); o=subset.Options(); o.flavor='woff2'; o.layout_features=['tnum','kern']; o.hinting=False; o.name_IDs=[0,1,2,13,14]
    s=subset.Subsetter(o); s.populate(text='0123456789%.kKmMGTB/ '); s.subset(g); g.flavor='woff2'; g.save(f'doto-{w}.woff2'); print(w,len(base64.b64encode(open(f'doto-{w}.woff2','rb').read())))
