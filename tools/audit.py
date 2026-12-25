"""Local release preflight. Never echo matching content."""
import pathlib, re, subprocess

def git(*args):
    return subprocess.check_output(['git', *args])

suspect = re.compile(rb'-----BEGIN [A-Z ]*PRIVATE KEY|(?:gh[pousr]_|github_pat_|AKIA|sk-live-|xox[baprs]-)[a-zA-Z0-9_-]{14,}|https?://[^/\s]+:[^/\s]+@|(?:password|api_key|secret|token)\s*[:=]\s*["\x27][^"\x27\n]{10,}', re.I)
bad_path = re.compile(r'(^|/)(\.env|\.aws|\.ssh|node_modules|credentials|ironvale-.*\.json)|\.(pem|log|sav|key)$', re.I)
def check(name, data):
    if bad_path.search(name) or b'\0' in data or suspect.search(data):
        raise SystemExit('Inspect before release: '+name)

for name in git('ls-files','--cached','--others','--exclude-standard','-z').decode().split('\0'):
    if name and pathlib.Path(name).is_file():
        check(name, pathlib.Path(name).read_bytes())
for row in git('ls-files','-s').decode().splitlines():
    meta, name = row.split('\t',1)
    check(name,git('cat-file','blob',meta.split()[1]))
if pathlib.Path("dist").is_dir():
    for file in pathlib.Path("dist").iterdir():
        check(str(file), file.read_bytes())
objects = git('rev-list','--objects','--all').decode().splitlines()
for row in objects:
    sha, _, name = row.partition(' ')
    kind = git('cat-file','-t',sha).strip().decode()
    if kind in ('blob','commit','tag'):
        check(name or sha,git('cat-file',kind,sha))
print('Checked working files, index and',len(objects),'reachable objects. Review release manifest manually too.')
