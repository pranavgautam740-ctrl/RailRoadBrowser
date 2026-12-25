"""Prepare an isolated Pages commit from the reviewed static build only."""
import subprocess
from pathlib import Path

def git(*args, data=None):
    return subprocess.check_output(['git', *args], input=data).decode().strip()

if git('status', '--porcelain'):
    raise SystemExit('Commit and verify the source before building a release.')
subprocess.run(['python3','tools/audit.py'], check=True)
subprocess.run(['npm','run','build'], check=True)
tree = []
for file in sorted(Path('dist').iterdir()):
    blob = git('hash-object', '-w', '--', str(file))
    tree.append(f'100644 blob {blob}\t{file.name}\n')
root = git('mktree', data=''.join(tree).encode())
base = 'refs/remotes/origin/gh-pages'
parents = ['-p', base] if git('for-each-ref','--format=%(refname)',base) else []
message = 'Publish Ironvale from ' + git('rev-parse','--short','HEAD')
commit = git('commit-tree',root,*parents,'-m',message)
git('update-ref','refs/heads/pages-candidate',commit)
print(git('ls-tree',commit))
subprocess.run(['python3','tools/audit.py'], check=True)
print('After manual review use git push origin pages-candidate:gh-pages')
