"""Read app-level Metal time deltas without recording window names or content."""
import subprocess as sp,plistlib,time,collections
def snapshot():
    result=collections.Counter()
    for entry in plistlib.loads(sp.check_output(['ioreg','-a','-r','-c','AGXDeviceUserClient'])):
        result[entry.get('IOUserClientCreator','unknown')]+=sum(u.get('accumulatedGPUTime',0) for u in entry.get('AppUsage',[]))
    return result
before=snapshot()
time.sleep(3)
after=snapshot()
for name,ns in (after-before).most_common(6):print(name,round(ns/1e6),'ms')
