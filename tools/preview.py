import pickle, sys
sys.argv=[sys.argv[0]]+sys.argv[1:]
import render as R
from PIL import Image
M=pickle.load(open('/tmp/arcade_M.pkl','rb'))
tiles={(x,y,7):{'items':[{'id':i} for i in t]} for (x,y),t in M.items()}
x0,y0,x1,y1=map(int,sys.argv[1:5]); out=sys.argv[5]; sc=float(sys.argv[6]) if len(sys.argv)>6 else 1
img=R.render(tiles,x0,y0,x1,y1,7); im=Image.fromarray(img)
if sc!=1: im=im.resize((int(im.width*sc),int(im.height*sc)))
im.save(out); print(im.size)
