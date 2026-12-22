from job import *
rois=[(2340,200),(1350,1180),(1240,1210),(1540,695),(1240,1210),(1530,990),(1510,750),(1310,800),(2300,730)]
for key in sys.argv[1:]:
    out=results/key
    for i,(x,y) in enumerate(rois):
        a=root.parent/'Phase66/Results/test15'/f'shot-{i}.png'
        b=out/f'shot-{i}.png'
        for label,vf in [('pair','scale=640:360:flags=lanczos'),('crop',f'crop=580:410:{x}:{y}')]:
            sp.run(['ffmpeg','-v','error','-y','-i',a,'-i',b,'-filter_complex',f'[0:v]{vf}[l];[1:v]{vf}[r];[l][r]hstack',out/f'{label}{i}.png'],check=True)
