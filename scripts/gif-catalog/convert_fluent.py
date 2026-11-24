import sys,json
from PIL import Image,ImageSequence
source,target=sys.argv[1:3]
license='MIT License. Copyright (c) Microsoft Corporation. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the Software), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED AS IS, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
with Image.open(source) as im:
 if im.n_frames<2 or im.n_frames>600:raise ValueError('Not a bounded animation')
 frames=[];durations=[]
 for i in range(1 if im.info.get('default_image') else 0,im.n_frames):
  im.seek(i);frames.append(im.convert('RGBA').copy());durations.append(max(20,round(im.info.get('duration',40))))
 frames[0].save(target,save_all=True,append_images=frames[1:],format='GIF',loop=0,duration=durations,disposal=2,comment=license.encode())
 print(json.dumps({'width':im.width,'height':im.height,'frames':len(frames)}))
