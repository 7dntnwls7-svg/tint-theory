#!/usr/bin/env node
// Jira 세션 기록 훅.
//   node jira-session-log.mjs start  ← SessionStart: 세션 시작 시점의 HEAD를 기록
//   node jira-session-log.mjs stop   ← Stop: 그 뒤 새 커밋이 있고 Jira 키가 보이면
//                                      Claude에게 해당 이슈에 댓글을 남기라고 한 번 요청
// 끄기: 환경 변수 JIRA_SESSION_LOG=0
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const STATE_DIR = join(homedir(), '.claude', 'jira-session-log');
const KEY_RE = /\b([A-Za-z][A-Za-z0-9]+-\d+)\b/g;
const MAX_COMMITS = 30;

function git(cwd, ...args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function loadState(sessionId) {
  try {
    return JSON.parse(readFileSync(join(STATE_DIR, `${sessionId}.json`), 'utf8'));
  } catch {
    return { repos: {} };
  }
}

function saveState(sessionId, state) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(join(STATE_DIR, `${sessionId}.json`), JSON.stringify(state, null, 2));
}

function jiraKeys(text) {
  const keys = new Set();
  for (const m of text.matchAll(KEY_RE)) {
    const key = m[1].toUpperCase();
    // 브랜치 이름에 흔한 접두어(UTF-8, SHA-256 등) 오탐을 줄인다
    if (!/^(UTF|SHA|ISO|RFC|CVE|X|V)-/.test(key)) keys.add(key);
  }
  return [...keys];
}

function main() {
  if (process.env.JIRA_SESSION_LOG === '0') return;
  const mode = process.argv[2];
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    return;
  }
  const sessionId = input.session_id;
  const cwd = input.cwd || process.cwd();
  if (!sessionId) return;

  const top = git(cwd, 'rev-parse', '--show-toplevel');
  const head = top && git(top, 'rev-parse', 'HEAD');
  if (!top || !head) return; // git 저장소가 아니거나 커밋이 없음

  const state = loadState(sessionId);
  const repo = state.repos[top];

  if (mode === 'start') {
    if (!repo) {
      state.repos[top] = { startHead: head, reportedHead: head };
      saveState(sessionId, state);
    }
    return;
  }

  if (mode !== 'stop' || input.stop_hook_active) return;

  if (!repo) {
    // 세션 도중 들어온 저장소: 지금을 기준점으로 삼는다
    state.repos[top] = { startHead: head, reportedHead: head };
    saveState(sessionId, state);
    return;
  }
  if (repo.reportedHead === head) return;

  const base = repo.reportedHead;
  const email = git(top, 'config', 'user.email');
  const logArgs = ['log', `--max-count=${MAX_COMMITS}`, '--format=%h%x09%s', `${base}..${head}`];
  if (email) logArgs.push(`--author=${email}`);
  const log = git(top, ...logArgs);

  // 이번 변경분은 처리한 것으로 기록 (같은 커밋으로 두 번 요청하지 않음)
  repo.reportedHead = head;
  saveState(sessionId, state);

  if (!log) return;

  const branch = git(top, 'rev-parse', '--abbrev-ref', 'HEAD') || '';
  let keys = jiraKeys(branch);
  if (keys.length === 0) keys = jiraKeys(log);
  if (keys.length === 0) return;

  // 전역(~/.claude)과 프로젝트(.claude)에 같은 훅이 함께 걸려 있어도 커밋당 한 번만 요청한다
  try {
    writeFileSync(join(STATE_DIR, `${sessionId}-${head}.lock`), '', { flag: 'wx' });
  } catch {
    return;
  }

  const stat = git(top, 'diff', '--shortstat', base, head) || '';
  const repoName = top.split(/[\\/]/).pop();

  const reason = [
    `[Jira 세션 기록] 이번 세션에서 새 커밋이 생겼습니다. 아래 이슈마다 Atlassian 커넥터로 댓글을 하나씩 남기세요: ${keys.join(', ')}`,
    `저장소: ${repoName} / 브랜치: ${branch}${stat ? ` / ${stat}` : ''}`,
    '커밋:',
    log,
    '',
    '규칙:',
    '- 댓글은 한국어로, 무엇을 왜 바꿨는지 3~6줄 요약 + 위 커밋 목록. 이 대화에서 확인된 사실만 쓴다.',
    '- 이슈 상태는 바꾸지 않는다 (사용자가 요청한 경우만).',
    '- Atlassian 커넥터가 로그인되지 않았거나 이슈를 찾을 수 없으면 댓글 없이 사용자에게 한 줄로 알리고 끝낸다.',
    '- 댓글을 남긴 뒤에는 이슈 키와 댓글 링크만 한 줄로 보고한다.',
  ].join('\n');

  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
}

main();
