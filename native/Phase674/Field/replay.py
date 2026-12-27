"""Re-render the wetness study using the original camera track and tangent-space beads."""
import json,subprocess as sp,sys
from pathlib import Path
r=Path('Results')
names=['Dry','Damp','Wet','MacroDry','MacroWet','Original','Grazing']+['Orbit'+str(k) for k in range(24)]
for name in names:
 options=json.loads((r/name/'run.json').read_text())['options']
 tag='UV'+name
 if (r/tag/'run.json').exists():continue
 cmd=[sys.executable,'Field/run.py',tag]
 for key,val in options.items():
  if key!='tag' and val is not False and val is not None:cmd.extend(['--'+key,str(val)])
 sp.run(cmd,check=True)
sp.run(['ffmpeg','-nostdin','-v','error','-n','-framerate','24','-i','Results/UVOrbit%d/display.png','-c:v','libx264','-pix_fmt','yuv420p','-crf','12','Results/UVOrbit.mp4'],check=True)
sp.run([sys.executable,'Field/sheet.py'],check=True)
