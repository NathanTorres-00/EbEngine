"""Sample machine conditions while the worker owns the GPU."""
import time,subprocess as sp,sys,json
from pathlib import Path
from load import sample
def measure():
    def get(*args):return sp.check_output(args,text=True).strip()
    return dict(unix=time.time(),gpu=sample(),battery=get('pmset','-g','batt'),swap=get('sysctl','-n','vm.swapusage'),
                free=__import__('shutil').disk_usage('.').free,
                renderers=[Path(x).name for x in get('ps','-axo','comm=').splitlines() if Path(x).name.lower() in ('eblab','blender','ebtrace','cloudtrace','tiletrace','fieldtrace','wavetrace')])
if __name__=='__main__':
    folder=Path('Results')/sys.argv[1]
    with (folder/'conditions.jsonl').open('x') as log:
        for _ in range(132):
            print(json.dumps(measure()),file=log,flush=True)
            if (folder/'checked.json').is_file():break
            time.sleep(10)
