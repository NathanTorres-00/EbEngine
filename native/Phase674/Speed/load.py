"""Sample total machine GPU utilization between renders."""
import subprocess as sp,re,time,json,sys
def sample():
    raw=sp.check_output(['ioreg','-r','-d','1','-c','AGXAccelerator'],text=True)
    return int(re.search(r'"Device Utilization %"=(\d+)',raw)[1])
def measure(n):
    values=[]
    for _ in range(n):
        time.sleep(1)
        values.append(sample())
    return dict(gpu=values,power=sp.check_output(['pmset','-g','batt'],text=True),time=time.time())
if __name__=='__main__':print(json.dumps(measure(int(sys.argv[1]))))
