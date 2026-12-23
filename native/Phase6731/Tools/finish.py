"""Check the color tags written by the join and record the delivery."""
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
    # The join already tagged both layers in one pass, so no second full copy is written.
    stream=sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=color_primaries,color_transfer,color_space','-of','csv=p=0',file],text=True).strip()
    assert stream=='bt709,bt709,bt709',stream
    elapsed=clock()-t
    save(report,dict(job=log['seconds'],tagSeconds=elapsed,total=log['seconds']+elapsed,sha=sha(file)))
    print(folder,load(report),flush=True)

if __name__=='__main__':
    for arg in sys.argv[1:]:finish(results/arg)
