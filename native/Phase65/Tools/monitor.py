from job import results,load,shots
import statistics,sys
for name in sys.argv[1:]:
    folder=results/name
    if not folder.exists():continue
    print(name)
    for i in range(8):
        path=folder/f'shot{i}.json'
        if path.exists():
            f=load(path)['frames']
            print(i,len(f),*[round(statistics.mean(row[k] for row in f),2) for k in ['ms','gpu','pipe','read']],max(r['thermalState'] for r in f))
    if (folder/'progress.log').exists():print((folder/'progress.log').read_text().splitlines()[-1:])
