import { existsSync }  from 'node:fs';
import { join, parse } from 'node:path';
import { cwd }         from 'node:process';
import { readFile }    from 'node:fs/promises';

const findFile = (file) => {
    let dir = cwd();

    while (dir !== parse(dir).root) {
        if (existsSync(join(dir, file))) {
            return dir;
        }

        dir = join(dir, '../');
    }
}

const root = findFile('.git');
const pack = findFile('package.json');

const readGit = async (filename) => {
    if (!root) {
        return undefined;
    }

    try {
        return await readFile(join(root, filename), 'utf8');
    } catch {
        return undefined;
    }
}

export const getCommit = async () => {
    const log = await readGit('.git/logs/HEAD');
    return process.env.RENDER_GIT_COMMIT
        || process.env.GIT_COMMIT
        || log?.split('\n')?.filter(String)?.pop()?.split(' ')[1]
        || 'unknown';
}

export const getBranch = async () => {
    if (process.env.CF_PAGES_BRANCH) {
        return process.env.CF_PAGES_BRANCH;
    }

    if (process.env.WORKERS_CI_BRANCH) {
        return process.env.WORKERS_CI_BRANCH;
    }

    const head = await readGit('.git/HEAD');
    return process.env.RENDER_GIT_BRANCH
        || process.env.GIT_BRANCH
        || head?.replace(/^ref: refs\\/heads\\//, '')?.trim()
        || 'main';
}

export const getRemote = async () => {
    const config = await readGit('.git/config');
    let remote = process.env.GIT_REMOTE
        || config?.split('\n')?.find(line => line.includes('url = '))?.split('url = ')[1];

    if (remote?.startsWith('git@')) {
        remote = remote.split(':')[1];
    } else if (remote?.startsWith('http')) {
        remote = new URL(remote).pathname.substring(1);
    }

    remote = remote?.replace(/\\.git$/, '');
    return remote || 'unknown';
}

export const getVersion = async () => {
    if (!pack) {
        throw 'no package root found';
    }

    const { version } = JSON.parse(
        await readFile(join(pack, 'package.json'), 'utf8')
    );

    return version;
}
