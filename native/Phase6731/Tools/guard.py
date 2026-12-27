"""Refuse overlapping Valley/Blender tests or jobs threatening the 15 GiB reserve."""
import subprocess, shutil, sys
def check(gib):
    free=shutil.disk_usage('.').free / (1<<30)
    if free<15+gib: raise SystemExit(f'{free:.2f} GiB free, need {15+gib:.2f}')
    jobs=subprocess.check_output(['ps','-axo','comm='],text=True).splitlines()
    busy=[p for p in jobs if p.strip().split('/')[-1].lower() in ('eblab','blender','energy','ebtrace','fieldtrace','cloudtrace','wavetrace','tiletrace','opticprobe','opticprobelayers')]
    if busy: raise SystemExit('GPU in use: '+str(busy))
if __name__=='__main__':check(float(sys.argv[1]))
