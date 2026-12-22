"""Screen full-sample configurations against the original images, then repeat the winner."""
from screen import *
choices=[]
for k,(opt,counts) in plans.items():
    folder=results/k
    quality=load(folder/'quality.json')
    worst=max(m['max'] for m in quality)
    timing=load(folder/'timing.json')
    eligible=(counts==baseline and len(quality)==9 and worst<=1 and k!='B')
    choices.append(dict(key=k,eligible=eligible,peak=worst,weighted=timing['weighted']))
winner=min((r for r in choices if r['eligible']),key=lambda r:r['weighted'])['key']
print('Selected',winner,flush=True)
save(results/'selection.json',dict(winner=winner,choices=choices))
screen('J',*plans[winner],reps=5)
sp.run(['node','Tools/compare67.mjs','J'],check=True)
assert max(r['max'] for r in load(results/'J/quality.json'))<=1
