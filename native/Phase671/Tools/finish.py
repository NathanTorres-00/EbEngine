"""Tag both the AVC stream and MP4 container without re-encoding."""
import subprocess as sp
from job import clock,load,save,results,sha
import sys

def finish(folder):
    file=folder/'River-Valley.mp4'
    report=folder/'delivery.json'
    log=load(folder/'run.json')
    if report.exists() and load(report)['job']==log['seconds'] and load(report)['sha']==sha(file):
        return
    t=clock()
    sp.run(['ffmpeg','-y','-v','error','-i',file,'-c','copy','-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',folder/'tagged.mp4'],check=True)
    (folder/'tagged.mp4').replace(file)
    elapsed=clock()-t
    save(report,dict(job=log['seconds'],tagSeconds=elapsed,total=log['seconds']+elapsed,sha=sha(file)))
    print(folder,load(report),flush=True)

if __name__=='__main__':
    for arg in sys.argv[1:]:finish(results/arg)
